import { Link } from "react-router-dom"

export default function Footer() {
  return (
    <footer className="border-t border-hairline mt-14 pt-6 pb-8 flex flex-wrap items-center justify-between gap-4 text-sm text-fg-dim">
      <span className="font-serif text-fg">Eidolon</span>
      <div className="flex flex-wrap gap-5">
        <Link to="/system" className="hover:text-fg">Settings</Link>
        <a href="https://github.com/Ayaan1911/Eidolon" target="_blank" rel="noreferrer" className="hover:text-fg">Source on GitHub</a>
      </div>
    </footer>
  )
}
