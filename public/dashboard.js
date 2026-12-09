const greeting = document.getElementById("greeting")
const weatherForm = document.getElementById("weather-form")
const cityInput = document.getElementById("city-input")
const suggestionsList = document.getElementById("suggestions-list")
const dashboardCities = ["Tokyo", "Reykjavik", "Marrakech", "Rio de Janeiro", "Cape Town"]
let dashboardPhotos = []
let dashboardIndex = 0
let debounceTimer

async function loadUser() {
    try {
        const response = await fetch("/api/auth/me")
        if (!response.ok) {
            window.location.href = "auth.html"
            return
        }
        const user = await response.json()
        greeting.textContent = `Welcome, ${user.displayName}!`
    } catch (error) {
        console.log(error)
    }
}

loadUser()

document.getElementById("logout-btn").addEventListener("click", async function () {
    await fetch("/api/auth/logout", { method: "POST" })
    window.location.href = "landing.html"
})

weatherForm.addEventListener("submit", function(e) {
    e.preventDefault()

    const city = cityInput.value.trim()
    if (!city) return
    window.location.href = `results.html?city=${encodeURIComponent(city)}`
})

cityInput.addEventListener("input", function() {
    clearTimeout(debounceTimer)

    const query = cityInput.value.trim()

    if (query === "") {
        suggestionsList.innerHTML = ""
        return
    }

    debounceTimer = setTimeout(function() {
        getSuggestions(query)
    }, 300)
})

async function getSuggestions(query) {
    try {
        const response = await fetch(`/api/geocode?q=${encodeURIComponent(query)}`)
        const data = await response.json()

        suggestionsList.innerHTML = ""
        if (!Array.isArray(data)) return

        data.forEach(function (entry) {
            const li = document.createElement("li")
            li.textContent = `${entry.name}, ${entry.country}`

            li.addEventListener("click", function() {
                cityInput.value = entry.name
                suggestionsList.innerHTML = ""
                window.location.href = `results.html?lat=${entry.lat}&lon=${entry.lon}&name=${encodeURIComponent(entry.name)}`
            })
            suggestionsList.appendChild(li)
        })
    } catch (error) {
        console.log(error)
    }
}

async function loadDashboardBackground() {
    for (const city of dashboardCities) {
        try {
            const response = await fetch(`/api/photo?q=${encodeURIComponent(city)}`)
            const data = await response.json()
            if (data.url) {
                dashboardPhotos.push(data.url)
            }
        } catch (error) {
            console.log(error)
        }
    }

    if (dashboardPhotos.length > 0) {
        showDashboardBackground()
        setInterval(function() {
            dashboardIndex = (dashboardIndex + 1) % dashboardPhotos.length
            showDashboardBackground()
        }, 8000)
    }
}

function showDashboardBackground() {
    document.body.style.backgroundImage = `url("${dashboardPhotos[dashboardIndex]}")`
}

loadDashboardBackground()