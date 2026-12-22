/**
 * AMMIS — leva o carrinho da loja para o checkout externo.
 * Um único ponto cuida dos botões "Finalizar pedido" da gaveta e da página do carrinho.
 */
(function () {
  'use strict';

  const CHECKOUT_URL = 'https://checkout.ammismoda.com.br';
  const CHECKOUT_BUTTONS = [
    'a[href*="/checkout"]',
    'button[name="checkout"]',
    'button[type="submit"][value="checkout"]',
    '.checkout-button',
    '.cart__checkout',
    '.cart__checkout-button',
    '#checkout-button',
    '#CartDrawer-Checkout',
  ].join(', ');

  let activeButton = null;

  function setBusy(button) {
    activeButton = button;
    if (!button) return;
    button.setAttribute('aria-busy', 'true');
    button.setAttribute('aria-disabled', 'true');
  }

  function release() {
    if (activeButton instanceof Element) {
      activeButton.removeAttribute('aria-busy');
      activeButton.removeAttribute('aria-disabled');
    }
    activeButton = null;
  }

  function showError(message) {
    const target = document.getElementById('CartDrawer-CartErrors') || document.getElementById('cart-errors');
    if (target) target.textContent = message;
  }

  function goToCheckout(button) {
    if (activeButton) return;
    setBusy(button || document.body);
    showError('');

    fetch('/cart.js', { headers: { Accept: 'application/json' }, cache: 'no-store' })
      .then((response) => {
        if (!response.ok) throw new Error(`Carrinho indisponível (${response.status})`);
        return response.json();
      })
      .then((cart) => {
        const items = cart.items.map((item) => ({
          variant_id: item.variant_id,
          quantity: item.quantity,
        }));
        if (!items.length) throw new Error('Carrinho vazio');
        window.location.href = `${CHECKOUT_URL}/c/${btoa(JSON.stringify({ items }))}`;
      })
      .catch((error) => {
        console.error(error);
        release();
        showError('Não foi possível abrir o pagamento agora. Tente novamente em alguns segundos.');
      });
  }

  function intercept(event, button) {
    event.preventDefault();
    event.stopPropagation();
    goToCheckout(button);
  }

  document.addEventListener(
    'click',
    (event) => {
      const button = event.target.closest?.(CHECKOUT_BUTTONS);
      if (button) intercept(event, button);
    },
    true
  );

  // Enter dentro do carrinho também leva ao checkout externo.
  document.addEventListener(
    'submit',
    (event) => {
      const form = event.target;
      const isCartForm =
        form.id === 'CartDrawer-Form' || form.id === 'cart-form' || form.getAttribute('action')?.includes('/cart');
      const button = event.submitter || document.activeElement;
      if (isCartForm && (button?.matches?.(CHECKOUT_BUTTONS) || button?.textContent?.toLowerCase().includes('checkout'))) {
        intercept(event, button);
      }
    },
    true
  );

  // Ao voltar do checkout, o navegador pode restaurar a página com o botão ocupado.
  window.addEventListener('pageshow', release);
})();
