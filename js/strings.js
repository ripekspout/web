/* Text the scripts write into the page, in each language the site is published in. <html lang> picks the set.
   Text written in the HTML itself is translated in scripts/i18n/id.mjs instead. */
(() => {
  const text = {
    en: {
      openSpout: 'Open spout',
      closeSpout: 'Close spout',
      fitNote: (drawn, listed) => `Illustrative shape · spout drawn at ${drawn} mm to fit this bag (listed: ${listed} mm)`,
      notSure: 'Not sure yet',
      position: { Side: 'Side', Center: 'Center' },
      yes: 'Yes',
      no: 'No',
      spec: { length: 'Length', width: 'Width', thickness: 'Film thickness', nozzle: 'Nozzle diameter', position: 'Nozzle position', handle: 'Carry handle' },
      specFooter: 'Specifications as listed by REPACK. Contact our team to confirm availability and quantities.\n' +
        'REPACK Packaging · rkkadm@gmail.com · +62 (021) 29437922 · Mon to Sat, 8:30 AM to 5:00 PM',
      notImage: 'That file is not a PNG, JPG or WebP image. Choose another.',
      showing: name => `Showing ${name} on the bag. Use the sliders to size and place it.`,
      cannotOpen: 'That image could not be opened. Try a different file.',
      removed: 'Image removed.',
      saved: 'Preview picture saved to your downloads. Attach it to your WhatsApp message.',
      designMessage: (bag, film) => `Hello REPACK, I would like to print my design on the ${bag}, on ${film} film. ` +
        'I have a preview picture to attach. Could we go through the minimum order and pricing?',
      bagMessage: (bag, film) => `Hello REPACK, I'm interested in the ${bag} on ${film} film. ` +
        'Could we go through the minimum order and pricing?',
      guideTitle: bag => `REPACK: ${bag}, artwork size guide`,
      front: 'Front',
      back: 'Back',
      guideNotes: position => [
        'Printable area: the whole front and the whole back. The bottom of the bag is not printed.',
        `Spout: ${position}. Keep important artwork clear of the spout.`,
        'Sizes as listed by REPACK. Confirm your artwork with our sales team before printing.'
      ],
      required: 'Please enter this information.',
      enquiry: {
        greeting: 'Hello REPACK, I would like to ask about your spout bags.',
        bag: 'Bag', filling: 'Filling', quantity: 'Quantity', name: 'Name', phone: 'Phone / WhatsApp', email: 'Email', notes: 'Notes',
        toConfirm: 'To confirm', notGiven: 'Not given', none: 'None',
        subject: 'Spout bag enquiry',
        openedWhatsapp: 'Your enquiry is open in WhatsApp in a new tab. Press send there. Nothing has been sent yet.',
        openedEmail: 'Your enquiry is open in your email app. Press send there. Nothing has been sent yet.',
        openWhatsapp: 'Didn’t open? Open WhatsApp',
        openEmail: 'Didn’t open? Open your email app'
      }
    },
    id: {
      openSpout: 'Buka spout',
      closeSpout: 'Tutup spout',
      fitNote: (drawn, listed) => `Bentuk ilustrasi · spout digambar ${drawn} mm agar muat di model ini (tercantum: ${listed} mm)`,
      notSure: 'Belum yakin',
      position: { Side: 'Samping', Center: 'Tengah' },
      yes: 'Ya',
      no: 'Tidak',
      spec: { length: 'Panjang', width: 'Lebar', thickness: 'Ketebalan film', nozzle: 'Diameter nozzle', position: 'Posisi nozzle', handle: 'Pegangan' },
      specFooter: 'Spesifikasi sesuai daftar REPACK. Hubungi tim kami untuk memastikan ketersediaan dan jumlah.\n' +
        'REPACK Packaging · rkkadm@gmail.com · +62 (021) 29437922 · Senin sampai Sabtu, 08.30 sampai 17.00',
      notImage: 'File itu bukan gambar PNG, JPG, atau WebP. Pilih file lain.',
      showing: name => `Menampilkan ${name} di kemasan. Gunakan slider untuk mengatur ukuran dan posisinya.`,
      cannotOpen: 'Gambar itu tidak bisa dibuka. Coba file lain.',
      removed: 'Gambar dihapus.',
      saved: 'Gambar pratinjau sudah tersimpan di folder unduhan. Lampirkan ke pesan WhatsApp Anda.',
      designMessage: (bag, film) => `Halo REPACK, saya ingin mencetak desain saya di ${bag} dengan film ${film}. ` +
        'Saya punya gambar pratinjau untuk dilampirkan. Bisa kita bahas jumlah minimum pesanan dan harganya?',
      bagMessage: (bag, film) => `Halo REPACK, saya tertarik dengan ${bag} dengan film ${film}. ` +
        'Bisa kita bahas jumlah minimum pesanan dan harganya?',
      guideTitle: bag => `REPACK: ${bag}, panduan ukuran desain`,
      front: 'Depan',
      back: 'Belakang',
      guideNotes: position => [
        'Area cetak: seluruh bagian depan dan belakang. Bagian bawah kemasan tidak dicetak.',
        `Spout: ${position}. Jangan letakkan bagian penting desain di dekat spout.`,
        'Ukuran sesuai daftar REPACK. Konfirmasi desain Anda dengan tim sales kami sebelum dicetak.'
      ],
      required: 'Mohon isi kolom ini.',
      enquiry: {
        greeting: 'Halo REPACK, saya ingin bertanya tentang spout pouch Anda.',
        bag: 'Model', filling: 'Isi', quantity: 'Jumlah', name: 'Nama', phone: 'Telepon / WhatsApp', email: 'Email', notes: 'Catatan',
        toConfirm: 'Akan dikonfirmasi', notGiven: 'Tidak diisi', none: 'Tidak ada',
        subject: 'Pertanyaan spout pouch',
        openedWhatsapp: 'Pertanyaan Anda sudah terbuka di WhatsApp di tab baru. Tekan kirim di sana. Belum ada yang terkirim.',
        openedEmail: 'Pertanyaan Anda sudah terbuka di aplikasi email. Tekan kirim di sana. Belum ada yang terkirim.',
        openWhatsapp: 'Tidak terbuka? Buka WhatsApp',
        openEmail: 'Tidak terbuka? Buka aplikasi email'
      }
    }
  };
  window.RepackText = text[document.documentElement.lang.slice(0, 2)] || text.en;
})();
