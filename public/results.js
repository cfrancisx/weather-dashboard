const username = localStorage.getItem("username")
if (!username) {
    window.location.href = "landing.html"
}

const result = document.getElementById("result")
const weatherEffects = document.getElementById("weather-effects")
const cityDescription = document.getElementById("city-description")
const readMoreBtn = document.getElementById("read-more-btn")
const weatherVideo = document.getElementById("weather-video")

let latestRequestId = 0

readMoreBtn.addEventListener("click", function() {
    cityDescription.classList.toggle("expanded")
    if (cityDescription.classList.contains("expanded")) {
        readMoreBtn.textContent = "Show less"
    } else {
        readMoreBtn.textContent = "Read more"
    }
})

const weatherClassMap = {
    Rain: "weather-rain",
    Drizzle: "weather-rain",
    Thunderstorm: "weather-thunderstorm",
    Snow: "weather-snow",
    Clear: "weather-clear",
    Clouds: "weather-clouds"
}

function triggerResultAnimation() {
    result.classList.remove("animate-in")
    void result.offsetWidth
    result.classList.add("animate-in")
}

function getWeather(city) {
    return loadWeather(`/api/weather?city=${encodeURIComponent(city)}`, city)
}

function getWeatherByCoords(lat, lon, displayName) {
    return loadWeather(`/api/weather?lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lon)}`, displayName)
}

async function loadWeather(url, displayName) {
    const requestId = ++latestRequestId
    result.textContent = "Loading ...."
    triggerResultAnimation()

    try {
        const response = await fetch(url)
        const data = await response.json()

        if (requestId !== latestRequestId) return

        if (response.status === 404) {
            result.textContent = "City Not Found"
            triggerResultAnimation()
            return
        }

        if (!response.ok) {
            result.textContent = "Weather is unavailable right now. Please try again."
            triggerResultAnimation()
            return
        }

        const label = displayName || data.name
        const condition = data.weather[0].main

        updateWeatherEffect(condition)
        playWeatherVideo(condition)
        getCityDescription(label)
        getCityPhoto(label)
        initMap(data.coord.lat, data.coord.lon, data.name)
        result.textContent = `${data.name}: ${data.main.temp}°C, ${data.weather[0].description}`
        triggerResultAnimation()
    } catch (error) {
        console.log(error)
        result.textContent = "Something went wrong. Please try again."
        triggerResultAnimation()
    }
}

async function playWeatherVideo(condition) {
    try {
        const response = await fetch(`/api/video?condition=${encodeURIComponent(condition)}`)
        const data = await response.json()
        if (!data.url) return

        weatherVideo.src = data.url
        weatherVideo.style.display = "block"
        weatherVideo.play().catch(function (error) {
            console.log(error)
        })

        setTimeout(function() {
            weatherVideo.style.display = "none"
        }, 5000)
    } catch (error) {
        console.log(error)
    }
}

async function getCityDescription(city) {
    try {
        const response = await fetch(`/api/description?title=${encodeURIComponent(city)}`)
        const data = await response.json()

        if (!data.extract) {
            cityDescription.textContent = ""
            readMoreBtn.style.display = "none"
            return
        }

        cityDescription.textContent = data.extract
        cityDescription.classList.remove("expanded")
        readMoreBtn.textContent = "Read more"
        readMoreBtn.style.display = "inline-block"
    } catch (error) {
        console.log(error)
    }
}

async function getCityPhoto(city) {
    try {
        const response = await fetch(`/api/photo?q=${encodeURIComponent(city)}`)
        const data = await response.json()
        if (!data.url) return

        document.body.style.backgroundImage = `url("${data.url}")`
    } catch (error) {
        console.log(error)
    }
}

function updateWeatherEffect(condition) {
    weatherEffects.className = ""
    void weatherEffects.offsetWidth
    const effectClass = weatherClassMap[condition]
    if (effectClass) {
        weatherEffects.classList.add(effectClass)
    }
}

function initMap(lat, lon, cityName) {
    const map = L.map("map").setView([lat, lon], 11)

    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "© OpenStreetMap contributors"
    }).addTo(map)

    const popup = document.createElement("div")
    popup.textContent = cityName
    L.marker([lat, lon]).addTo(map).bindPopup(popup)
}

const params = new URLSearchParams(window.location.search)
const cityParam = params.get("city")
const latParam = params.get("lat")
const lonParam = params.get("lon")
const nameParam = params.get("name")

if (username) {
    if (latParam && lonParam) {
        getWeatherByCoords(latParam, lonParam, nameParam)
    } else if (cityParam) {
        getWeather(cityParam)
    } else {
        result.textContent = "Search for a city to see the weather."
    }
}