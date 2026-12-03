const unsplashKey = "4TO6wZrhOklH3vnvojkPUvaQxvTkoTo9Rbq0CFxuDjU"
const cities = ["Tokyo", "Paris", "New York", "Dubai", "Santorini"]
let bgPhotos = []
let currentIndex = 0

async function loadBackgroundPhotos() {
    for (const city of cities) {
        const url = `https://api.unsplash.com/search/photos?query=${city}&client_id=${unsplashKey}`
        try {
            const response = await fetch(url);
            const data = await response.json()
            if (data.results.length > 0) {
                bgPhotos.push(data.results[0].urls.regular)
            }
        } catch (error) {
            console.log(error)
        }
    }

    if (bgPhotos.length > 0) {
        showBackground()
        setInterval(function() {
            currentIndex = (currentIndex + 1) % bgPhotos.length
            showBackground()
        }, 5000)
    }
}

function showBackground() {
    const landingBg = document.getElementById("landing-bg")
    landingBg.style.backgroundImage = `url("${bgPhotos[currentIndex]}")`
}

loadBackgroundPhotos()