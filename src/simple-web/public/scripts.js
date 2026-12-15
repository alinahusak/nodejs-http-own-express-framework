console.log("scripts.js was loaded from the Node server");

const form = document.getElementById("login-form");
const status = document.getElementById("status");

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const data = Object.fromEntries(new FormData(form));

  try {
    const res = await fetch("/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
    const body = await res.json();
    status.textContent = `${res.status}: ${body.message ?? body.error}`;
  } catch {
    status.textContent = "This server does not handle /login yet.";
  }
});
