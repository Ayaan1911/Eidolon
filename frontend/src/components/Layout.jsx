import { Outlet, useLocation } from "react-router-dom"
import { useEffect, useRef } from "react"
import Nav from "./Nav"
import Footer from "./Footer"

export default function Layout() {
  const { pathname } = useLocation()
  const main = useRef(null)
  const previousPath = useRef(pathname)
  useEffect(() => {
    const heading = main.current?.querySelector("h1")?.textContent
    document.title = heading ? `${heading} | Eidolon` : "Eidolon"
    if (previousPath.current !== pathname) main.current?.focus()
    previousPath.current = pathname
  }, [pathname])
  return (
    <div className="min-h-screen">
      <a href="#main-content" onClick={() => main.current?.focus()}
        className="sr-only focus:not-sr-only focus:absolute focus:left-6 focus:top-3 focus:z-50 focus:bg-beacon focus:px-4 focus:py-2 focus:text-on-beacon">
        Skip to main content
      </a>
      <Nav />
      <div className="max-w-5xl mx-auto px-6 pb-4 pt-12">
        <main key={pathname} id="main-content" ref={main} tabIndex={-1} className="page-enter">
          <Outlet />
        </main>
        <Footer />
      </div>
    </div>
  )
}
