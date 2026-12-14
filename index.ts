import index from "./index.html"

// Listens on every interface so an iPad on the same Wi-Fi can open http://<this-computer-ip>:3000.
Bun.serve({
  hostname: "0.0.0.0",
  port: 3000,
  routes: { "/": index },
  development: { hmr: true, console: true }
})
console.log("http://localhost:3000")
