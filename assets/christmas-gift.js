(() => {
  if (window.ammisChristmasGift) return;
  window.ammisChristmasGift = true;
  const nativeFetch = window.fetch.bind(window);
  const dialog = document.getElementById('ChristmasGiftDialog');
  const money = cents => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(cents / 100);
  let timer, attempts = 0, request = 0, previousEligible = null, pendingAdd = false, lastQuote = null, lastCart = null;
  const storageGet = key => { try { return sessionStorage.getItem(key); } catch (_) { return null; } };
  const storageSet = (key, value) => { try { sessionStorage.setItem(key, value); } catch (_) { /* Private browsing. */ } };
  document.querySelectorAll('[data-christmas-close]').forEach(button => button.addEventListener('click', () => dialog.close()));
  dialog?.addEventListener('click', event => { if (event.target === dialog) { const r = dialog.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close(); } });

  function render(cart, quote, added) {
    document.querySelectorAll('[data-christmas-summary], .christmas-gift-line-price').forEach(node => node.remove());
    document.querySelectorAll('.christmas-gift-priced').forEach(node => node.classList.remove('christmas-gift-priced'));
    if (document.querySelector('[data-progressive]')) {
      dialog?.close();
      return;
    }
    if (!quote.enabled || !quote.unpaired_quantity) dialog?.close();
    const active = quote.enabled && quote.eligible_quantity > 0;
    const savings = active ? quote.discount_cents : 0;
    const drawerTotal = document.getElementById('CartDrawer-FinalTotal');
    if (drawerTotal) drawerTotal.textContent = money(Math.max(0, cart.total_price - savings));
    const installmentDisplay = document.getElementById('CartDrawer-InstallmentDisplay');
    if (installmentDisplay && active) {
      const total = Math.max(0, cart.total_price - savings);
      const count = Math.min(Number(dialog?.dataset.maxInstallments) || 12, Math.floor(total / (Number(dialog?.dataset.minInstallmentCents) || 25000)));
      installmentDisplay.textContent = count > 0 ? `em até ${count}x de ${money(Math.round(total / count))} sem juros` : '';
      installmentDisplay.style.display = count > 0 ? 'block' : 'none';
    }
    const drawerDiscount = document.getElementById('CartDrawer-DiscountValue');
    if (drawerDiscount) {
      drawerDiscount.textContent = `− ${money(cart.total_discount + savings)}`;
      document.getElementById('CartDrawer-DiscountRow').style.display = cart.total_discount + savings > 0 ? 'flex' : 'none';
    }
    document.querySelectorAll('.cart__blocks .totals__subtotal-value').forEach(node => { node.textContent = money(Math.max(0, cart.total_price - savings)); });
    if (!active) return;
    const message = quote.pair_count > 0 ? `${quote.pair_count} ${quote.pair_count === 1 ? 'dupla formada' : 'duplas formadas'}${savings ? ` · Economia de ${money(savings)}` : ''}.` : 'Escolha mais uma peça para completar seu presente.';
    document.querySelectorAll('.cart-drawer__footer, .cart__blocks-content').forEach(parent => {
      const note = document.createElement('div'); note.className = 'christmas-gift-summary'; note.dataset.christmasSummary = '';
      const title = document.createElement('strong'); title.textContent = 'Christmas Gift Selection';
      const text = document.createElement('span'); text.textContent = message;
      note.append(title, text);
      if (quote.unpaired_quantity) { const link = document.createElement('a'); link.href = '/collections/christmas-gift'; link.textContent = ' Complete seu presente.'; note.append(link); }
      parent.prepend(note);
    });
    // Apportion the server's variant discount over native cart lines with the same variant.
    const remaining = new Map(quote.lines.map(line => [String(line.variant_id), { discount: line.discount_cents, quantity: line.quantity }]));
    cart.items.forEach((item, index) => {
      const line = remaining.get(String(item.variant_id));
      if (!line) return;
      const saving = line.quantity === item.quantity ? line.discount : Math.floor(line.discount * item.quantity / line.quantity);
      line.discount -= saving; line.quantity -= item.quantity;
      if (!saving) return;
      [`CartDrawer-Item-${index + 1}`, `CartItem-${index + 1}`].forEach(id => {
        const row = document.getElementById(id); if (!row) return;
        const target = row.querySelector('.cart-item__details') || row.querySelector('td'); if (!target) return;
        row.classList.add('christmas-gift-priced');
        const price = document.createElement('span'); price.className = 'christmas-gift-line-price';
        const original = document.createElement('del'); original.textContent = money(item.final_line_price);
        price.append(original, document.createTextNode(`${money(Math.max(0, item.final_line_price - saving))} · Christmas Gift`));
        target.append(price);
      });
    });
    const fingerprint = cart.items.map(item => `${item.key}:${item.quantity}`).sort().join('|');
    const lastShown = Number(storageGet('christmas-gift:last-shown') || 0);
    if (added && previousEligible !== null && quote.eligible_quantity > previousEligible && quote.unpaired_quantity && Date.now() - lastShown > 60000 && storageGet('christmas-gift:last-cart') !== fingerprint && dialog && !dialog.open) {
      dialog.showModal();
      storageSet('christmas-gift:last-shown', String(Date.now())); storageSet('christmas-gift:last-cart', fingerprint);
    }
  }
  async function refresh() {
    const sequence = ++request;
    const added = pendingAdd; pendingAdd = false;
    try {
      const cartResponse = await nativeFetch('/cart.js', { headers: { Accept: 'application/json' }, cache: 'no-store' });
      if (!cartResponse.ok) throw new Error('Cart unavailable');
      const cart = await cartResponse.json();
      const items = cart.items.map(item => ({ id: item.variant_id, quantity: item.quantity }));
      const response = await nativeFetch(`https://checkout.ammismoda.com.br/api/christmas-gift/quote?items=${encodeURIComponent(JSON.stringify(items))}`, { credentials: 'omit', cache: 'no-store', headers: { Accept: 'application/json' } });
      if (!response.ok) throw new Error('Quote unavailable');
      const quote = await response.json(); if (sequence !== request) return;
      lastQuote = quote; lastCart = cart; attempts = 0;
      render(cart, quote, added); previousEligible = quote.eligible_quantity;
    } catch (_) {
      if (sequence !== request) return;
      // Do not leave an old promotional quote on a changed cart.
      document.querySelectorAll('[data-christmas-summary], .christmas-gift-line-price').forEach(node => node.remove());
      document.querySelectorAll('.christmas-gift-priced').forEach(node => node.classList.remove('christmas-gift-priced'));
      lastQuote = null;
      if (++attempts < 3) { clearTimeout(timer); timer = setTimeout(refresh, 1500 * attempts); }
      else if (previousEligible) showUnavailable();
    }
  }
  // Só aparece para quem já tinha peças da campanha no carrinho.
  function showUnavailable() {
    document.querySelectorAll('.cart-drawer__footer, .cart__blocks-content').forEach(parent => {
      const note = document.createElement('div'); note.className = 'christmas-gift-summary'; note.dataset.christmasSummary = ''; note.setAttribute('role', 'status');
      const title = document.createElement('strong'); title.textContent = 'Christmas Gift Selection';
      const text = document.createElement('span'); text.textContent = 'Não conseguimos mostrar o desconto agora. Ele será conferido ao finalizar o pedido. ';
      const retry = document.createElement('button'); retry.type = 'button'; retry.textContent = 'Tentar de novo';
      retry.addEventListener('click', () => { note.remove(); attempts = 0; refresh(); });
      note.append(title, text, retry); parent.prepend(note);
    });
  }
  function schedule(added = false) { attempts = 0; pendingAdd ||= added; clearTimeout(timer); timer = setTimeout(refresh, 180); }
  window.fetch = function(input, options) {
    const url = new URL(typeof input === 'string' || input instanceof URL ? input : input.url, location.href);
    const mutation = url.origin === location.origin && /\/cart\/(add|change|update|clear)(\.js)?$/.test(url.pathname);
    const response = nativeFetch(input, options);
    if (mutation) response.then(result => { if (result.ok) schedule(/\/add/.test(url.pathname)); }).catch(() => {});
    return response;
  };
  if (typeof subscribe === 'function' && typeof PUB_SUB_EVENTS !== 'undefined') subscribe(PUB_SUB_EVENTS.cartUpdate, () => schedule());
  // Some theme controls render new sections after their cart request has finished.
  const observer = new MutationObserver(records => {
    if (!lastQuote || !lastCart) return;
    if (records.some(record => [...record.addedNodes].some(node => node.nodeType === 1 && (node.matches?.('cart-drawer, cart-items, .drawer__inner, .js-contents, .js-contents-totals') || node.querySelector?.('#CartDrawer-FinalTotal'))))) schedule();
  });
  observer.observe(document.body, { childList: true, subtree: true });
  window.addEventListener('pageshow', () => schedule());
  schedule();
})();
