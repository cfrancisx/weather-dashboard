const form = document.getElementById("auth-form")
const nameInput = document.getElementById("name-input")
const emailInput = document.getElementById("email-input")
const passwordInput = document.getElementById("password-input")
const errorText = document.getElementById("auth-error")
const submitBtn = document.getElementById("auth-submit")
const title = document.getElementById("auth-title")
const subtitle = document.getElementById("auth-subtitle")
const switchText = document.getElementById("switch-text")
const switchBtn = document.getElementById("switch-btn")

let mode = "login"

function render() {
    const signingUp = mode === "signup"
    nameInput.hidden = !signingUp
    nameInput.required = signingUp
    passwordInput.autocomplete = signingUp ? "new-password" : "current-password"
    title.textContent = signingUp ? "Create your account" : "Welcome back"
    subtitle.textContent = signingUp ? "It takes a few seconds" : "Log in to see your weather"
    submitBtn.textContent = signingUp ? "Sign up" : "Log in"
    switchText.textContent = signingUp ? "Already have an account?" : "New here?"
    switchBtn.textContent = signingUp ? "Log in" : "Create an account"
    errorText.textContent = ""
}

switchBtn.addEventListener("click", function () {
    mode = mode === "login" ? "signup" : "login"
    render()
})

form.addEventListener("submit", async function (e) {
    e.preventDefault()
    errorText.textContent = ""
    submitBtn.disabled = true

    const body = {
        email: emailInput.value.trim(),
        password: passwordInput.value
    }
    if (mode === "signup") {
        body.displayName = nameInput.value.trim()
    }

    try {
        const response = await fetch(`/api/auth/${mode}`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(body)
        })
        const data = await response.json()

        if (!response.ok) {
            errorText.textContent = data.error || "Something went wrong"
            return
        }

        window.location.href = "dashboard.html"
    } catch (error) {
        console.log(error)
        errorText.textContent = "Could not reach the server. Try again."
    } finally {
        submitBtn.disabled = false
    }
})

// Already signed in? Skip straight to the dashboard
fetch("/api/auth/me").then(function (response) {
    if (response.ok) {
        window.location.href = "dashboard.html"
    }
})

render()