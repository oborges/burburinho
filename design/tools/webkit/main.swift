// A window with the WebKit of this Mac, driven over stdin/stdout by webkit.ts. One JSON command per line:
//   {"id":1,"do":"size","w":390,"h":844} {"id":2,"do":"go","url":"..."} {"id":3,"do":"js","code":"..."} {"id":4,"do":"shot","file":"..."}
// This is the engine of Safari on macOS with a phone-sized page. It is not an iPhone: no iOS keyboard, touch, or browser bars.
import Cocoa
import WebKit

final class Driver: NSObject, WKNavigationDelegate {
  var view: WKWebView!, window: NSWindow!, waiting: Any?
  func make(_ w: Double, _ h: Double, _ boot: String) {
    let c = WKWebViewConfiguration(); c.websiteDataStore = .nonPersistent()
    c.userContentController.addUserScript(WKUserScript(source: boot, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    let r = NSRect(x: 0, y: 0, width: w, height: h)
    view = WKWebView(frame: r, configuration: c); view.navigationDelegate = self
    view.customUserAgent = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1"
    // The window stays off the screen. Without this WebKit treats it as hidden and stops transitions half way.
    let off = NSSelectorFromString("_setWindowOcclusionDetectionEnabled:")
    if view.responds(to: off) { typealias F = @convention(c) (AnyObject, Selector, Bool) -> Void; unsafeBitCast(view.method(for: off), to: F.self)(view, off, false) }
    window?.orderOut(nil)
    window = NSWindow(contentRect: r, styleMask: [.borderless], backing: .buffered, defer: false); window.contentView = view
    window.setFrameOrigin(NSPoint(x: -4000, y: -4000)); window.orderBack(nil)
  }
  func say(_ id: Any, _ value: Any?, _ error: String? = nil) {
    var o: [String: Any] = ["id": id]; if let error { o["error"] = error } else { o["value"] = value ?? NSNull() }
    let d = (try? JSONSerialization.data(withJSONObject: o)) ?? Data("{\"id\":\(id),\"error\":\"unreadable\"}".utf8)
    FileHandle.standardOutput.write(d + Data("\n".utf8))
  }
  func webView(_ v: WKWebView, didFinish n: WKNavigation!) { if let w = waiting { waiting = nil; say(w, true) } }
  func webView(_ v: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { if let w = waiting { waiting = nil; say(w, nil, e.localizedDescription) } }
  func run(_ m: [String: Any]) {
    let id = m["id"] ?? 0
    switch m["do"] as? String {
    case "size": make(m["w"] as! Double, m["h"] as! Double, m["boot"] as? String ?? ""); say(id, true)
    case "go": waiting = id; view.load(URLRequest(url: URL(string: m["url"] as! String)!))
    case "js": view.callAsyncJavaScript("return await eval(code)", arguments: ["code": m["code"] as! String], in: nil, in: .page) { r in
        switch r { case .success(let v): self.say(id, v); case .failure(let e): self.say(id, nil, "\((e as NSError).userInfo["WKJavaScriptExceptionMessage"] ?? e)") } }
    case "shot":
      let c = WKSnapshotConfiguration(); c.snapshotWidth = NSNumber(value: Double(view.frame.width)); c.afterScreenUpdates = true
      view.takeSnapshot(with: c) { image, e in
        guard let t = image?.tiffRepresentation, let b = NSBitmapImageRep(data: t), let p = b.representation(using: .png, properties: [:]) else { return self.say(id, nil, "\(String(describing: e))") }
        try? p.write(to: URL(fileURLWithPath: m["file"] as! String)); self.say(id, true) }
    case "version": say(id, (Bundle(for: WKWebView.self).infoDictionary?["CFBundleVersion"] as? String) ?? "?")
    default: say(id, nil, "unknown command")
    }
  }
}
let app = NSApplication.shared; app.setActivationPolicy(.prohibited)
let driver = Driver()
Thread.detachNewThread {
  while let line = readLine() { if let m = try? JSONSerialization.jsonObject(with: Data(line.utf8)) as? [String: Any] { DispatchQueue.main.async { driver.run(m) } } }
  exit(0)
}
app.run()
