/**
 * Contador de modais abertos (D-13). Os atalhos globais de teclado só valem com o contador em zero.
 * Fica fora do estado do React de propósito: o manipulador de teclado lê o valor na hora do evento.
 */
let openModals = 0;

export function registerOpenModal(): () => void {
  openModals += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    openModals = Math.max(0, openModals - 1);
  };
}

export function isAnyModalOpen(): boolean {
  return openModals > 0;
}
