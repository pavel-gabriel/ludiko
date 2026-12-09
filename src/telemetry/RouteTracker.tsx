import { useEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { trackPage } from './track'

/** Reports every page change to the usage stats (the route PATTERN is computed inside; query and hash are ignored) */
export default function RouteTracker() {
  const { pathname } = useLocation()
  useEffect(() => { trackPage(pathname) }, [pathname])
  return null
}
