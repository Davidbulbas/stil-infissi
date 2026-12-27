import { JSDOM } from 'jsdom'
import jquery from 'jquery'

// No resource loading or script execution in the server renderer.
export function load(source) {
  const dom = new JSDOM(source)
  const $ = jquery(dom.window)
  $.html = () => dom.serialize()
  return $
}
