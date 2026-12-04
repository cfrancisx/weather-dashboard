const cities = ["Tokyo", "Paris", "New York", "Dubai", "Santorini"]
let bgPhotos = []
let currentIndex = 0

async function loadBackgroundPhotos() {
    for (const city of cities) {
        try {
            const response = await fetch(`/api/photo?q=${encodeURIComponent(city)}`)
            const data = await response.json()
            if (data.url) {
                bgPhotos.push(data.url)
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