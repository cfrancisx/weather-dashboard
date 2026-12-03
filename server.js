require("dotenv").config()
const express = require("express")
const app = express()
const PORT = process.env.PORT || 3000

// ---------- simple in-memory cache ----------
const cache = new Map()
const CACHE_TTL = 10 * 60 * 1000 // 10 minutes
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

function setCached(key, data) {
    if (cache.size >= CACHE_MAX) {
        cache.delete(cache.keys().next().value) // drop the oldest entry
    }
    cache.set(key, { data, expires: Date.now() + CACHE_TTL })
}

app.use(express.static("public"))

app.get("/api/health", (req, res) => {
    res.json({ status: "ok" })
})

app.get("/api/weather", async (req, res) => {
    const { city, lat, lon } = req.query
    const key = process.env.OPENWEATHER_KEY
    const base = "https://api.openweathermap.org/data/2.5/weather"
    let url
    let cacheKey

    if (lat && lon) {
        if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lon))) {
            return res.status(400).json({ error: "lat and lon must be numbers" })
        }
        url = `${base}?lat=${Number(lat)}&lon=${Number(lon)}&appid=${key}&units=metric`
        cacheKey = `coords:${Number(lat).toFixed(2)},${Number(lon).toFixed(2)}`
    } else if (typeof city === "string" && city.trim() && city.length <= 100) {
        url = `${base}?q=${encodeURIComponent(city.trim())}&appid=${key}&units=metric`
        cacheKey = `city:${city.trim().toLowerCase()}`
    } else {
        return res.status(400).json({ error: "city or lat/lon required" })
    }

    const cached = getCached(cacheKey)
    if (cached) {
        console.log(`cache HIT: ${cacheKey}`)
        res.set("X-Cache", "HIT")
        return res.json(cached)
    }

    try {
        const response = await fetch(url)
        const data = await response.json()

        if (response.ok) {
            setCached(cacheKey, data) // only successful responses are cached
        }

        console.log(`cache MISS: ${cacheKey}`)
        res.set("X-Cache", "MISS")
        res.status(response.status).json(data)
    } catch (error) {
        console.log(error.message)
        res.status(502).json({ error: "Weather service unavailable" })
    }
})

app.listen(PORT, () => {
    console.log(`Server is running on port ${PORT}`)
})