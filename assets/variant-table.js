class VariantTable extends HTMLElement {
  constructor() {
    super();
    this.debounceTimers = new Map();
    this.lastSuccessfulQty = new Map();
    this._cartIconAbortController = null;
  }

  connectedCallback() {
    this._boundHandleClick = this.handleClick.bind(this);
    this._boundHandleChange = this.handleChange.bind(this);
    this.addEventListener('click', this._boundHandleClick);
    this.addEventListener('change', this._boundHandleChange);
    this.syncWithCart();
  }

  disconnectedCallback() {
    this.removeEventListener('click', this._boundHandleClick);
    this.removeEventListener('change', this._boundHandleChange);
    this.debounceTimers.forEach((timer) => clearTimeout(timer));
    this.debounceTimers.clear();
    if (this._cartIconAbortController) {
      this._cartIconAbortController.abort();
    }
  }

  handleClick(event) {
    const button = event.target.closest('.variant-table__quantity-button, .variant-table__delete-button');
    if (!button) return;

    const variantId = button.dataset.variantId;
    const input = this.querySelector(`input[data-variant-id="${variantId}"]`);
    if (!input) return;

    let currentQty = parseInt(input.value, 10) || 0;
    const step = parseInt(input.step, 10) || 1;

    if (button.name === 'minus') {
      if (currentQty <= 0) return;
      const newQty = Math.max(0, currentQty - step);
      this.syncVariantQuantity(variantId, newQty, input);
    } else if (button.name === 'plus') {
      const max = input.max ? parseInt(input.max, 10) : Infinity;
      const newQty = Math.min(max, currentQty + step);
      this.syncVariantQuantity(variantId, newQty, input);
    } else if (button.name === 'delete') {
      if (currentQty <= 0) return;
      this.syncVariantQuantity(variantId, 0, input);
    }
  }

  handleChange(event) {
    const input = event.target.closest('.variant-table__quantity-input');
    if (!input) return;

    const variantId = input.dataset.variantId;
    let newQty = parseInt(input.value, 10) || 0;

    if (newQty < 0) newQty = 0;
    const max = input.max ? parseInt(input.max, 10) : Infinity;
    if (newQty > max) newQty = max;

    input.value = newQty;
    this.syncVariantQuantity(variantId, newQty, input);
  }

  syncVariantQuantity(variantId, newQuantity, input) {
    // Clear existing debounce timer for this variant
    if (this.debounceTimers.has(variantId)) {
      clearTimeout(this.debounceTimers.get(variantId));
    }

    // Set optimistic UI update
    input.value = newQuantity;
    this.updateRowTotal(input, newQuantity);
    this.hideError(variantId);

    // Debounce the API call
    const timer = setTimeout(() => {
      this.sendCartUpdate(variantId, newQuantity, input);
    }, 300);

    this.debounceTimers.set(variantId, timer);
  }

  async fetchCart() {
    const response = await fetch('/cart.js', {
      credentials: 'same-origin',
      cache: 'no-store',
      headers: {
        'Accept': 'application/json'
      }
    });

    if (!response.ok) {
      throw new Error('Unable to fetch cart. Please try again.');
    }

    return response.json();
  }

  async sendCartUpdate(variantId, newQuantity, input) {
    // Clean up the fired timer so the Map doesn't grow unbounded
    this.debounceTimers.delete(variantId);

    const lastCartQty = this.lastSuccessfulQty.get(variantId) || 0;
    let endpoint, body;

    if (newQuantity === 0) {
      // Remove from cart
      endpoint = '/cart/change.js';
      body = { id: variantId, quantity: 0 };
    } else if (lastCartQty === 0 && newQuantity > 0) {
      // Add new item to cart
      endpoint = '/cart/add.js';
      body = { items: [{ id: variantId, quantity: newQuantity }] };
    } else {
      // Update existing item quantity
      endpoint = '/cart/change.js';
      body = { id: variantId, quantity: newQuantity };
    }

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        credentials: 'same-origin',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(body)
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.description || `HTTP error! status: ${response.status}`);
      }

      await response.json(); // Consume body (add.js returns item, change.js returns cart)
    } catch (error) {
      console.error('VariantTable: cart update failed', error);
      const lastQty = this.lastSuccessfulQty.get(variantId) || 0;
      input.value = lastQty;
      this.updateRowTotal(input, lastQty);
      this.showError(variantId, error.message || 'Unable to update quantity. Please try again.');
      return;
    }

    // POST succeeded — now fetch canonical state separately so a fetch failure
    // doesn't falsely revert a successful cart update.
    try {
      const cart = await this.fetchCart();
      this.updateRowFromCart(cart, variantId);
      this.updateCartCount(cart);
    } catch (fetchError) {
      console.warn('VariantTable: cart updated but unable to verify state', fetchError);
      // Keep optimistic UI; user can continue. State will sync on next interaction.
    }
  }

  updateRowFromCart(cart, targetVariantId) {
    const cartItem = cart.items.find(item => item.variant_id === parseInt(targetVariantId, 10));
    const qty = cartItem ? cartItem.quantity : 0;

    const input = this.querySelector(`input[data-variant-id="${targetVariantId}"]`);
    if (input) {
      input.value = qty;
      this.updateRowTotal(input, qty);
      this.lastSuccessfulQty.set(targetVariantId, qty);
    }
  }

  updateRowTotal(input, qty) {
    const row = input.closest('.variant-table__row');
    const price = parseInt(row.dataset.variantPrice, 10) || 0;
    const totalEl = row.querySelector('[data-variant-total]');

    if (totalEl) {
      const total = qty * price;
      totalEl.textContent = this.formatMoney(total);
    }
  }

  updateCartCount(cart) {
    // 1. Notify theme components (cart drawer, recipient-form, product-info, etc.)
    if (typeof publish === 'function' && typeof PUB_SUB_EVENTS !== 'undefined') {
      publish(PUB_SUB_EVENTS.cartUpdate, {
        source: 'variant-table',
        cartData: cart,
      }).catch(() => {});
    }

    // 2. Re-render header cart bubble from server via Section Rendering API.
    //    This is the same pattern cart.js uses for the cart drawer — always
    //    fetch fresh server-rendered markup so icons, translations, and
    //    conditional logic never drift from the Liquid template.
    const cartIcon = document.getElementById('cart-icon-bubble');
    if (!cartIcon) return;

    // Cancel any in-flight section fetch so stale responses don't overwrite fresh ones
    if (this._cartIconAbortController) {
      this._cartIconAbortController.abort();
    }
    this._cartIconAbortController = new AbortController();

    fetch(`${window.routes?.cart_url || '/cart'}?section_id=cart-icon-bubble`, {
      credentials: 'same-origin',
      cache: 'no-store',
      signal: this._cartIconAbortController.signal,
    })
      .then((response) => {
        if (!response.ok) throw new Error('Failed to fetch cart icon section');
        return response.text();
      })
      .then((htmlText) => {
        const html = new DOMParser().parseFromString(htmlText, 'text/html');
        const source = html.querySelector('.cart-icon-bubble');
        if (source) cartIcon.innerHTML = source.innerHTML;
      })
      .catch((error) => {
        if (error.name === 'AbortError') return;
        console.error('VariantTable: failed to update cart icon', error);
      });

    this.updateFooterTotals(cart);
  }

  updateFooterTotals(cart) {
    const totalItemsEl = this.querySelector('[data-total-items]');
    const subtotalEl = this.querySelector('[data-product-subtotal]');

    if (totalItemsEl) {
      totalItemsEl.textContent = cart.item_count || 0;
    }

    if (subtotalEl) {
      subtotalEl.textContent = this.formatMoney(cart.total_price || 0);
    }
  }

  async syncWithCart() {
    try {
      const cart = await this.fetchCart();

      // Update all rows from cart state
      this.querySelectorAll('.variant-table__row').forEach(row => {
        const variantId = row.dataset.variantId;
        this.updateRowFromCart(cart, variantId);
      });

      this.updateCartCount(cart);
    } catch (error) {
      console.error('VariantTable: initial cart sync failed', error);
    }
  }

  showError(variantId, message) {
    const row = this.querySelector(`.variant-table__row[data-variant-id="${variantId}"]`);
    if (!row) return;

    const errorEl = row.querySelector('.variant-table__error');
    if (errorEl) {
      errorEl.textContent = message;
      errorEl.hidden = false;
    }
  }

  hideError(variantId) {
    const row = this.querySelector(`.variant-table__row[data-variant-id="${variantId}"]`);
    if (!row) return;

    const errorEl = row.querySelector('.variant-table__error');
    if (errorEl) {
      errorEl.textContent = '';
      errorEl.hidden = true;
    }
  }

  formatMoney(cents) {
    if (typeof Shopify !== 'undefined' && Shopify.Currency && Shopify.Currency.formatMoney) {
      return Shopify.Currency.formatMoney(cents, Shopify.currency.active);
    }

    // Fallback formatting
    const formatter = new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: window.Shopify && window.Shopify.currency ? window.Shopify.currency.active : 'USD'
    });
    return formatter.format(cents / 100);
  }
}

customElements.define('variant-table', VariantTable);
