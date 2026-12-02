import { Routes, Route, Link } from "react-router-dom"
import { FindingsProvider } from "./context/FindingsContext"
import Layout from "./components/Layout"
import ToolPage from "./components/ToolPage"
import Home from "./pages/Home"
import EmailCheck from "./components/EmailCheck"
import PasswordCheck from "./components/PasswordCheck"
import PhotoCheck from "./components/PhotoCheck"
import RepoScan from "./components/RepoScan"
import Dossier from "./components/Dossier"
import TrapLab from "./components/TrapLab"
import System from "./components/System"

// Keep the tool introductions short and specific about what each check does.
const intro = {
  email:
    "Check whether an email address appears in known breach data. Results are added to your dossier.",
  password:
    "Check whether a password appears in known leaks. Your password stays in this browser; only a five-character hash prefix is sent to Have I Been Pwned.",
  photo:
    "Upload a photo to inspect its embedded location, device and capture-time metadata, when present.",
  repo:
    "Scan public, non-fork repositories for credential patterns on their default branches. Scan limits apply; private repositories and commit history are excluded.",
  dossier:
    "Review your email, photo and repository results. Entries reset on refresh; download a report to keep them.",
  trapLab:
    "Create decoy links and review visit alerts. Try the demo, or sign in as an admin to deploy traps in systems you control.",
  system:
    "Choose your motion and dossier preferences.",
}

export default function App() {
  return (
    <FindingsProvider>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route
            path="email"
            element={
              <ToolPage title="Email breach check" intro={intro.email}>
                <EmailCheck />
              </ToolPage>
            }
          />
          <Route
            path="password"
            element={
              <ToolPage title="Password breach check" intro={intro.password}>
                <PasswordCheck />
              </ToolPage>
            }
          />
          <Route
            path="photo"
            element={
              <ToolPage title="Photo metadata check" intro={intro.photo}>
                <PhotoCheck />
              </ToolPage>
            }
          />
          <Route
            path="repo"
            element={
              <ToolPage title="GitHub secret scan" intro={intro.repo}>
                <RepoScan />
              </ToolPage>
            }
          />
          <Route
            path="dossier"
            element={
              <ToolPage title="Dossier" intro={intro.dossier}>
                <Dossier />
              </ToolPage>
            }
          />
          <Route
            path="trap-lab"
            element={
              <ToolPage title="Trap Lab" intro={intro.trapLab}>
                <TrapLab />
              </ToolPage>
            }
          />
          <Route
            path="system"
            element={
              <ToolPage title="Settings" intro={intro.system}>
                <System />
              </ToolPage>
            }
          />
          <Route path="*" element={<ToolPage title="Page not found" intro="This page does not exist."><Link to="/" className="text-fg underline">Return home</Link></ToolPage>} />
        </Route>
      </Routes>
    </FindingsProvider>
  )
}
