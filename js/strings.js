/* Text the scripts write into the page, in each language the site is published in. <html lang> picks the set.
   Text written in the HTML itself is translated in scripts/i18n/id.mjs instead. */
(() => {
  const text = {
    en: {
      openSpout: 'Open spout',
      closeSpout: 'Close spout',
      fitNote: (drawn, listed) => `Illustrative shape · spout drawn at ${drawn} mm to fit this bag (you chose ${listed} mm)`,
      notSure: 'Not sure yet',
      position: { corner: 'Corner', center: 'Center' },
      colours: { white: 'White', black: 'Black', red: 'Red', blue: 'Blue', green: 'Green', yellow: 'Yellow' },
      customColour: hex => `Custom (${hex})`,
      specs: { length: 'Length', width: 'Width', thickness: 'Film thickness', nozzle: 'Nozzle diameter', position: 'Nozzle position', colour: 'Nozzle colour', handle: 'Carry handle', shape: 'Shape' },
      uniqueShape: 'Apple, die-cut',
      uniqueSummary: bag => `Unique shaped pouch like the apple example, corner spout, nozzle in ${bag.colourName.toLowerCase()}`,
      uniqueNote: 'Unique shape example · illustrative, not to scale',
      uniqueLoading: 'Loading the apple pouch…',
      uniqueFailed: 'The apple pouch could not be loaded. Choose it again to retry.',
      yes: 'Yes', no: 'No',
      // A short name for the bag the customer set up, and the full description sent to sales.
      sizeSummary: bag => `${bag.width} × ${bag.length} mm · ${bag.nozzle} mm nozzle`, // on the size button
      bagTitle: bag => `${bag.positionName} spout bag, ${bag.width} × ${bag.length} mm (width × length)`,
      bagSummary: bag => `${bag.positionName} spout, ${bag.width} × ${bag.length} mm (width × length), ${bag.nozzle} mm nozzle in ${bag.colourName.toLowerCase()}, ${bag.handle ? 'with' : 'no'} carry handle`,
      quoteOption: summary => `The bag I set up: ${summary}`,
      faceName: { front: 'front', back: 'back' },
      pickFor: face => `Choose an image for the ${face}`,
      removeFor: face => `Remove ${face} image`,
      slidersFor: face => `${face === 'front' ? 'Front' : 'Back'} design`,
      backUsesFront: 'The back shows the front design. Choose “Its own design” to give it a different one.',
      backBlank: 'The back is left plain.',
      notImage: 'That file is not a PNG, JPG or WebP image. Choose another.',
      showing: (name, face) => `Showing ${name} on the ${face}. Use the sliders under the 3D view to size and place it.`,
      cannotOpen: 'That image could not be opened. Try a different file.',
      removed: 'Image removed.',
      saved: 'Preview picture saved to your downloads. Attach it to your WhatsApp message.',
      // sides: 'front', 'back', 'same' (one design on both) or 'both' (a different design on each)
      designMessage: (bag, film, sides) => `Hello REPACK, I would like to print my design on a spout bag (${bag}), on ${film} film, ` +
        { front: 'on the front only. ', back: 'on the back only. ', same: 'with the same design on the front and back. ', both: 'with a different design on the front and back. ' }[sides] +
        'I have a preview picture to attach. Could we go through the minimum order and pricing?',
      guideTitle: bag => `REPACK: ${bag}, artwork size guide`,
      guideSubtitle: 'Place your artwork inside the shaded area on each face: between the side seals, above the bottom gusset.',
      front: 'Front',
      back: 'Back',
      artworkArea: 'Artwork area',
      artworkWhere: 'Between the side seals',
      sealLabel: 'Side seal',
      gussetLabel: 'Bottom gusset, not printed',
      guideNotes: (position, handle) => [
        'Artwork area (shaded): inside the side seals, from the top edge down to the bottom gusset. The gusset is not printed.',
        `Spout: ${position}. Keep important artwork clear of the spout.`,
        ...(handle ? ['Keep important artwork clear of the carry handle cut-out.'] : []),
        'Drawing not to scale. Our sales team will confirm exact artwork sizes before printing.'
      ],
      required: 'Please enter this information.',
      enquiry: {
        greeting: 'Hello REPACK, I would like to ask about your spout bags.',
        bag: 'Bag', filling: 'Filling', quantity: 'Quantity', name: 'Name', phone: 'Phone / WhatsApp', email: 'Email', notes: 'Notes',
        toConfirm: 'To confirm', notGiven: 'Not given', none: 'None',
        subject: 'Spout bag enquiry',
        ready: 'Your enquiry is ready. Choose how to send it. Nothing has been sent yet.'
      }
    },
    id: {
      openSpout: 'Buka spout',
      closeSpout: 'Tutup spout',
      fitNote: (drawn, listed) => `Bentuk ilustrasi · spout digambar ${drawn} mm agar muat di kemasan ini (pilihan Anda: ${listed} mm)`,
      notSure: 'Belum yakin',
      position: { corner: 'Sudut', center: 'Tengah' },
      colours: { white: 'Putih', black: 'Hitam', red: 'Merah', blue: 'Biru', green: 'Hijau', yellow: 'Kuning' },
      customColour: hex => `Khusus (${hex})`,
      specs: { length: 'Panjang', width: 'Lebar', thickness: 'Ketebalan film', nozzle: 'Diameter nozzle', position: 'Posisi nozzle', colour: 'Warna nozzle', handle: 'Pegangan', shape: 'Bentuk' },
      uniqueShape: 'Apel, die-cut',
      uniqueSummary: bag => `pouch bentuk unik seperti contoh apel, spout di sudut, nozzle warna ${bag.colourName.toLowerCase()}`,
      uniqueNote: 'Contoh bentuk unik · hanya ilustrasi, bukan skala sebenarnya',
      uniqueLoading: 'Memuat pouch apel…',
      uniqueFailed: 'Pouch apel tidak bisa dimuat. Pilih lagi untuk mencoba ulang.',
      yes: 'Ya', no: 'Tidak',
      sizeSummary: bag => `${bag.width} × ${bag.length} mm · nozzle ${bag.nozzle} mm`,
      bagTitle: bag => `Spout pouch dengan spout di ${bag.positionName.toLowerCase()}, ${bag.width} × ${bag.length} mm (lebar × panjang)`,
      bagSummary: bag => `spout di ${bag.positionName.toLowerCase()}, ${bag.width} × ${bag.length} mm (lebar × panjang), nozzle ${bag.nozzle} mm warna ${bag.colourName.toLowerCase()}, ${bag.handle ? 'dengan' : 'tanpa'} pegangan`,
      quoteOption: summary => `Kemasan yang saya atur: ${summary}`,
      faceName: { front: 'depan', back: 'belakang' },
      pickFor: face => `Pilih gambar untuk bagian ${face}`,
      removeFor: face => `Hapus gambar ${face}`,
      slidersFor: face => `Desain ${face === 'front' ? 'depan' : 'belakang'}`,
      backUsesFront: 'Bagian belakang memakai desain depan. Pilih “Desain sendiri” untuk memberinya desain lain.',
      backBlank: 'Bagian belakang dibiarkan polos.',
      notImage: 'File itu bukan gambar PNG, JPG, atau WebP. Pilih file lain.',
      showing: (name, face) => `Menampilkan ${name} di bagian ${face}. Gunakan slider di bawah tampilan 3D untuk mengatur ukuran dan posisinya.`,
      cannotOpen: 'Gambar itu tidak bisa dibuka. Coba file lain.',
      removed: 'Gambar dihapus.',
      saved: 'Gambar pratinjau sudah tersimpan di folder unduhan. Lampirkan ke pesan WhatsApp Anda.',
      designMessage: (bag, film, sides) => `Halo REPACK, saya ingin mencetak desain saya di spout pouch (${bag}) dengan film ${film}, ` +
        { front: 'hanya di bagian depan. ', back: 'hanya di bagian belakang. ', same: 'dengan desain yang sama di bagian depan dan belakang. ', both: 'dengan desain berbeda di bagian depan dan belakang. ' }[sides] +
        'Saya punya gambar pratinjau untuk dilampirkan. Bisa kita bahas jumlah minimum pesanan dan harganya?',
      guideTitle: bag => `REPACK: ${bag}, panduan ukuran desain`,
      guideSubtitle: 'Letakkan desain Anda di dalam area yang diarsir di setiap sisi: di antara seal samping, di atas gusset bawah.',
      front: 'Depan',
      back: 'Belakang',
      artworkArea: 'Area desain',
      artworkWhere: 'Di antara seal samping',
      sealLabel: 'Seal samping',
      gussetLabel: 'Gusset bawah, tidak dicetak',
      guideNotes: (position, handle) => [
        'Area desain (diarsir): di dalam seal samping, dari tepi atas sampai gusset bawah. Gusset tidak dicetak.',
        `Spout: ${position}. Jangan letakkan bagian penting desain di dekat spout.`,
        ...(handle ? ['Jangan letakkan bagian penting desain di dekat lubang pegangan.'] : []),
        'Gambar tidak sesuai skala. Tim sales kami akan mengonfirmasi ukuran desain yang tepat sebelum dicetak.'
      ],
      required: 'Mohon isi kolom ini.',
      enquiry: {
        greeting: 'Halo REPACK, saya ingin bertanya tentang spout pouch Anda.',
        bag: 'Model', filling: 'Isi', quantity: 'Jumlah', name: 'Nama', phone: 'Telepon / WhatsApp', email: 'Email', notes: 'Catatan',
        toConfirm: 'Akan dikonfirmasi', notGiven: 'Tidak diisi', none: 'Tidak ada',
        subject: 'Pertanyaan spout pouch',
        ready: 'Pertanyaan Anda sudah siap. Pilih cara mengirimnya. Belum ada yang terkirim.'
      }
    }
  };
  window.RepackText = text[document.documentElement.lang.slice(0, 2)] || text.en;
})();
