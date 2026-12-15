/* Downloads and unpacks the hero film's frames away from the page's own thread, so that swiping and turning don't
   wait for either (js/film.js asks for the frames and draws them). */
const files = new Map();
self.onmessage = async ({ data: { id, f, url, crop, options } }) => {
  try {
    if (url) { // download
      const response = await fetch(url);
      if (!response.ok) throw 0;
      files.set(f, await response.blob());
      self.postMessage({ id, result: true });
    } else { // unpack; a browser that can't shrink it on the way gives the full-size picture
      const image = await createImageBitmap(files.get(f), ...crop, options).catch(() => createImageBitmap(files.get(f), ...crop));
      self.postMessage({ id, result: image }, [image]);
    }
  } catch { self.postMessage({ id, result: false }); }
};
