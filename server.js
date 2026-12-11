require("dotenv").config()
const express = require("express")
const app = express()
const PORT = process.env.PORT || 3000
const mongoose = require("mongoose")
const session = require("express-session")
const MongoStore = require("connect-mongo").default
const authRoutes = require("./routes/auth")
const { rateLimit } = require("express-rate-limit")
const helmet = require("helmet")

const MINUTE = 60 * 1000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

// ---------- simple in-memory cache ----------
const cache = new Map()
const CACHE_MAX = 500

function getCached(key) {
    const entry = cache.get(key)
    if (!entry) return null
    if (Date.now() > entry.expires) {
        cache.delete(key)
        return null
    }
    return entry.data
}

function setCached(key, data, ttl) {
    if (cache.size >= CACHE_MAX) {
        cache.delete(cache.keys().next().value) // drop the oldest entry
    }
    cache.set(key, { data, expires: Date.now() + ttl })
}

// Sends a cached answer if there is one; otherwise runs `load`,
// caches the result (only if it says it's cacheable) and sends it.
async function respondCached(res, cacheKey, ttl, load) {
    const cached = getCached(cacheKey)
    if (cached) {
        console.log(`cache HIT: ${cacheKey}`)
        res.set("X-Cache", "HIT")
        return res.json(cached)
    }

    try {
        const { status, data, cacheable } = await load()
        if (cacheable) {
            setCached(cacheKey, data, ttl)
        }
        console.log(`cache MISS: ${cacheKey}`)
        res.set("X-Cache", "MISS")
        res.status(status).json(data)
    } catch (error) {
        console.log(error.message) // never log URLs: they can contain keys
        res.status(502).json({ error: "Upstream service unavailable" })
    }
}

// Returns trimmed text, or null if the value isn't a usable string
function cleanText(value) {
    if (typeof value !== "string") return null
    const text = value.trim()
    if (!text || text.length > 100) return null
    return text
}
// --------------------------------------------

app.get("/", (req, res) => {
    res.redirect("/landing.html")
})

app.set("trust proxy", 1) // Render sits behind a proxy; needed for secure cookies
const isProduction = process.env.NODE_ENV === "production"

app.use(helmet({
    contentSecurityPolicy: {
        directives: {
            scriptSrc: ["'self'", "https://unpkg.com"],
            imgSrc: [
                "'self'",
                "data:",
                "https://images.unsplash.com",
                "https://unpkg.com",
                "https://*.tile.openstreetmap.org"
            ],
            mediaSrc: ["'self'", "https://videos.pexels.com", "https://player.vimeo.com"],
            connectSrc: ["'self'"],
            // On plain http://localhost this directive would break every request
            upgradeInsecureRequests: isProduction ? [] : null
        }
    },
    // OpenStreetMap's tile servers require a Referer header, and helmet's
    // default "no-referrer" would get your map tiles blocked
    referrerPolicy: { policy: "strict-origin-when-cross-origin" },
    crossOriginEmbedderPolicy: false
}))

const apiLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 120,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "Too many requests. Please slow down." }
})
app.use("/api", apiLimiter)
app.use(express.json({ limit: "10kb" }))
app.use(session({
    name: "aurora.sid",
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({ mongoUrl: process.env.MONGODB_URI }),
    cookie: {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        maxAge: 7 * 24 * 60 * 60 * 1000
    }
}))
app.use("/api/auth", authRoutes)

function requireAuth(req, res, next) {
    if (!req.session.userId) {
        return res.status(401).json({ error: "Not signed in" })
    }
    next()
}

// Signed-out visitors never get the dashboard or results pages
app.get(["/dashboard.html", "/results.html"], (req, res, next) => {
    if (!req.session.userId) {
        return res.redirect("/auth.html")
    }
    next()
})

// Photos stay public (the landing page needs them), so limit them
const photoLimiter = rateLimit({
    windowMs: 60 * 1000,
    limit: 20,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "Too many requests. Please slow down." }
})

app.get("/", (req, res) => {
    res.redirect("/landing.html")
})

app.use(express.static("public"))

app.get("/api/health", (req, res) => {
    res.json({ status: "ok" })
})

// ---------- weather (OpenWeatherMap) ----------
app.get("/api/weather", requireAuth, async (req, res) => {
    const { city, lat, lon } = req.query
    const key = process.env.OPENWEATHER_KEY
    const base = "https://api.openweathermap.org/data/2.5/weather"
    let url
    let cacheKey

    if (lat && lon) {
       const latNum = Number(lat)
       const lonNum = Number(lon)
        if (!Number.isFinite(latNum) || !Number.isFinite(lonNum) ||
        latNum < -90 || latNum > 90 || lonNum < -180 || lonNum > 180) {
        return res.status(400).json({ error: "lat and lon out of range" })
}
        url = `${base}?lat=${Number(lat)}&lon=${Number(lon)}&appid=${key}&units=metric`
        cacheKey = `weather:coords:${Number(lat).toFixed(2)},${Number(lon).toFixed(2)}`
    } else if (cleanText(city)) {
        const name = cleanText(city)
        url = `${base}?q=${encodeURIComponent(name)}&appid=${key}&units=metric`
        cacheKey = `weather:city:${name.toLowerCase()}`
    } else {
        return res.status(400).json({ error: "city or lat/lon required" })
    }

    respondCached(res, cacheKey, 10 * MINUTE, async () => {
        const response = await fetch(url)
        const data = await response.json()
        return { status: response.status, data, cacheable: response.ok }
    })
})

// ---------- city suggestions (OpenWeatherMap geocoding) ----------
app.get("/api/geocode", requireAuth, async (req, res) => {
    const query = cleanText(req.query.q)
    if (!query) {
        return res.status(400).json({ error: "q required" })
    }

    const url = `https://api.openweathermap.org/geo/1.0/direct?q=${encodeURIComponent(query)}&limit=5&appid=${process.env.OPENWEATHER_KEY}`

    respondCached(res, `geo:${query.toLowerCase()}`, HOUR, async () => {
        const response = await fetch(url)
        const data = await response.json()
        return { status: response.status, data, cacheable: response.ok }
    })
})

// ---------- city photo (Unsplash) ----------
app.get("/api/photo", async (req, res) => {
    const query = cleanText(req.query.q)
    if (!query) {
        return res.status(400).json({ error: "q required" })
    }

    const url = `https://api.unsplash.com/search/photos?query=${encodeURIComponent(query)}&per_page=1`

    respondCached(res, `photo:${query.toLowerCase()}`, DAY, async () => {
        const response = await fetch(url, {
            headers: { Authorization: `Client-ID ${process.env.UNSPLASH_KEY}` }
        })
        const data = await response.json()

        if (!response.ok) {
            return { status: response.status, data, cacheable: false }
        }

        const photo = data.results && data.results[0]
        const slim = photo
            ? {
                url: photo.urls.regular,
                photographer: photo.user.name,
                photographerUrl: photo.user.links.html
            }
            : { url: null }

        return { status: 200, data: slim, cacheable: true }
    })
})

// ---------- weather video (Pexels) ----------
// The browser sends a weather condition, never a free-text search,
// so nobody can use your Pexels key as their own search engine.
const VIDEO_TERMS = {
    Rain: "rain falling",
    Drizzle: "light rain",
    Thunderstorm: "thunderstorm lightning",
    Snow: "snow falling",
    Clear: "sunny sky",
    Clouds: "cloudy sky"
}

app.get("/api/video", requireAuth, async (req, res) => {
    const { condition } = req.query

    // hasOwn matters: VIDEO_TERMS["constructor"] would otherwise be truthy
    if (typeof condition !== "string" || !Object.hasOwn(VIDEO_TERMS, condition)) {
        return res.json({ url: null })
    }

    const url = `https://api.pexels.com/videos/search?query=${encodeURIComponent(VIDEO_TERMS[condition])}&per_page=1`

    respondCached(res, `video:${condition}`, DAY, async () => {
        const response = await fetch(url, {
            headers: { Authorization: process.env.PEXELS_KEY }
        })
        const data = await response.json()

        if (!response.ok) {
            return { status: response.status, data, cacheable: false }
        }

        const video = data.videos && data.videos[0]
        let link = null
        if (video && video.video_files && video.video_files.length > 0) {
            const files = video.video_files
            const chosen = files.find((file) => file.quality === "sd") || files[0]
            link = chosen.link
        }

        return { status: 200, data: { url: link }, cacheable: true }
    })
})

// ---------- city description (Wikipedia) ----------
app.get("/api/description", requireAuth, async (req, res) => {
    const title = cleanText(req.query.title)
    if (!title) {
        return res.status(400).json({ error: "title required" })
    }

    const url = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`

    respondCached(res, `wiki:${title.toLowerCase()}`, DAY, async () => {
        const response = await fetch(url, {
            headers: {
                "User-Agent": "AuroraWeatherApp/1.0 (https://github.com/cfrancisx/weather-dashboard)"
            }
        })

        if (!response.ok) {
            const status = response.status === 404 ? 404 : 502
            return { status, data: { error: "No description found" }, cacheable: false }
        }

        const data = await response.json()
        return { status: 200, data: { extract: data.extract || null }, cacheable: true }
    })
})

app.use("/api", (req, res) => {
    res.status(404).json({ error: "Not found" })
})

app.use((error, req, res, next) => {
    if (error.type === "entity.parse.failed") {
        return res.status(400).json({ error: "Invalid JSON" })
    }
    if (error.type === "entity.too.large") {
        return res.status(413).json({ error: "Request too large" })
    }
    console.log(error.message)
    res.status(500).json({ error: "Something went wrong" })
})

mongoose.connect(process.env.MONGODB_URI)
    .then(() => {
        console.log("Connected to MongoDB")
        app.listen(PORT, () => {
            console.log(`Server is running on port ${PORT}`)
        })
    })
    .catch((error) => {
        console.log("MongoDB connection failed:", error.message)
        process.exit(1)
    })