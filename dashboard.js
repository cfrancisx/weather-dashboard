const greeting = document.getElementById("greeting")
const apiKey = "27997d1ec9b774e3c98c3dbe0133bdf4"
const weatherForm = document.getElementById("weather-form")
const cityInput = document.getElementById("city-input")
const suggestionsList = document.getElementById("suggestions-list")
const unsplashKey = "4TO6wZrhOklH3vnvojkPUvaQxvTkoTo9Rbq0CFxuDjU"
const dashboardCities = ["Tokyo", "Reykjavik", "Marrakech", "Rio de Janeiro", "Cape Town"]
let dashboardPhotos = []
let dashboardIndex = 0
let debounceTimer;

const username = localStorage.getItem("username")
if (username) {
    greeting.textContent = `Welcome, ${username}!`
} else {
   window.location.href = "landing.html"
}

weatherForm.addEventListener("submit", function(e) {
    e.preventDefault()

    const city = cityInput.value.trim()
    window.location.href = `results.html?city=${encodeURIComponent(city)}`
})

cityInput.addEventListener("input", function() {
    clearTimeout(debounceTimer)

    const query = cityInput.value

    if (query === "") {
        suggestionsList.innerHTML =""
        return;
    }

    debounceTimer = setTimeout(function() {
        getSuggestions(query)
    }, 300)
})

async function getSuggestions(query) {
    const url = `https://api.openweathermap.org/geo/1.0/direct?q=${query}&limit=5&appid=${apiKey}`
    try {
        const response = await fetch(url);
        const data = await response.json();

        suggestionsList.innerHTML = ""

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
            const response = await fetch(`https://api.unsplash.com/search/photos?query=${city}&client_id=${unsplashKey}`)
            const data = await response.json()
            if (data.results.length > 0) {
                dashboardPhotos.push(data.results[0].urls.regular)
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