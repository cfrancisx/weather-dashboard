const onboardingForm = document.getElementById("onboarding-form")
const nameInput = document.getElementById("name-input")
const ageInput = document.getElementById("age-input")

onboardingForm.addEventListener("submit", function(e) {
    e.preventDefault()
    const name = nameInput.value.trim()
    const age = parseInt(ageInput.value)

    localStorage.setItem("username", name)
    localStorage.setItem("userage", age)

    window.location.href = "dashboard.html"
})


