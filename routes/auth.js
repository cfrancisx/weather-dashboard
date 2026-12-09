const express = require("express")
const bcrypt = require("bcryptjs")
const { rateLimit } = require("express-rate-limit")
const User = require("../models/User")

const router = express.Router()

const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 20,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: { error: "Too many attempts. Please try again in a few minutes." }
})

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Used so a login for an unknown email takes as long as one for a real email
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 12)

function publicUser(user) {
    return { id: user._id, email: user.email, displayName: user.displayName }
}

// A new session id on every login/signup prevents session fixation
function startSession(req, user) {
    return new Promise((resolve, reject) => {
        req.session.regenerate((error) => {
            if (error) return reject(error)
            req.session.userId = user._id.toString()
            req.session.save((saveError) => (saveError ? reject(saveError) : resolve()))
        })
    })
}

router.post("/signup", authLimiter, async (req, res) => {
    const { email, password, displayName } = req.body || {}

    // typeof checks matter: they stop objects like {"$gt": ""} reaching the database
    if (typeof email !== "string" || email.length > 254 || !EMAIL_PATTERN.test(email.trim())) {
        return res.status(400).json({ error: "Enter a valid email address" })
    }
    if (typeof password !== "string" || password.length < 8 || Buffer.byteLength(password) > 72) {
        return res.status(400).json({ error: "Password must be 8 to 72 characters" })
    }
    const name = typeof displayName === "string" ? displayName.trim() : ""
    if (!name || name.length > 40) {
        return res.status(400).json({ error: "Enter a name of up to 40 characters" })
    }

    try {
        const passwordHash = await bcrypt.hash(password, 12)
        const user = await User.create({ email: email.trim(), passwordHash, displayName: name })
        await startSession(req, user)
        res.status(201).json(publicUser(user))
    } catch (error) {
        if (error.code === 11000) {
            return res.status(409).json({ error: "An account with that email already exists" })
        }
        console.log(error.message)
        res.status(500).json({ error: "Something went wrong" })
    }
})

router.post("/login", authLimiter, async (req, res) => {
    const { email, password } = req.body || {}

    if (typeof email !== "string" || typeof password !== "string" || password.length > 200) {
        return res.status(400).json({ error: "Email and password required" })
    }

    try {
        const user = await User.findOne({ email: email.trim().toLowerCase() })
        const matches = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH)

        // Same message for "no such email" and "wrong password" on purpose
        if (!user || !matches) {
            return res.status(401).json({ error: "Incorrect email or password" })
        }

        await startSession(req, user)
        res.json(publicUser(user))
    } catch (error) {
        console.log(error.message)
        res.status(500).json({ error: "Something went wrong" })
    }
})

router.post("/logout", (req, res) => {
    req.session.destroy(() => {
        res.clearCookie("aurora.sid")
        res.json({ ok: true })
    })
})

router.get("/me", async (req, res) => {
    if (!req.session.userId) {
        return res.status(401).json({ error: "Not signed in" })
    }

    try {
        const user = await User.findById(req.session.userId)
        if (!user) {
            return res.status(401).json({ error: "Not signed in" })
        }
        res.json(publicUser(user))
    } catch (error) {
        console.log(error.message)
        res.status(500).json({ error: "Something went wrong" })
    }
})

module.exports = router