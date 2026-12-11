export function notify(message, type = 'error') {
  document.dispatchEvent(new CustomEvent('classhub:notice', {
    detail: { message: String(message || 'Terjadi kesalahan. Coba lagi.'), type }
  }));
}

export function confirmAction(message, title = 'Konfirmasi tindakan') {
  return new Promise((resolve) => {
    document.dispatchEvent(new CustomEvent('classhub:confirm', {
      detail: { title, message, resolve }
    }));
  });
}
