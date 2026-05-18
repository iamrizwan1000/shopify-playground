class VariantTable extends HTMLElement {
  constructor() {
    super();
    this.debounceTimers = new Map();
    this.lastSuccessfulQty = new Map();
  }

  connectedCallback() {
    this.addEventListener('click', this.handleClick.bind(this));
    this.addEventListener('change', this.handleChange.bind(this));
    this.syncWithCart();
  }

  handleClick(event) {
    const button = event.target.closest('.variant-table__quantity-button');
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

  async sendCartUpdate(variantId, newQuantity, input) {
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

      const cart = await response.json();

      // Update from server response to confirm
      this.updateRowFromCart(cart, variantId);
      this.updateCartCount(cart);
      this.lastSuccessfulQty.set(variantId, newQuantity);
    } catch (error) {
      console.error('VariantTable: cart update failed', error);
      // Revert to last known good quantity
      const lastQty = this.lastSuccessfulQty.get(variantId) || 0;
      input.value = lastQty;
      this.updateRowTotal(input, lastQty);
      this.showError(variantId, error.message || 'Unable to update quantity. Please try again.');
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
    // Update header cart counter
    const cartCountBadges = document.querySelectorAll('.cart-count-bubble');
    cartCountBadges.forEach(badge => {
      if (cart.item_count > 0) {
        badge.textContent = cart.item_count;
        badge.classList.remove('hidden');
      } else {
        badge.textContent = '';
        badge.classList.add('hidden');
      }
    });

    // Dispatch custom event for other components
    document.dispatchEvent(new CustomEvent('cart:updated', {
      detail: { cart }
    }));
  }

  async syncWithCart() {
    try {
      const response = await fetch('/cart.js');
      if (!response.ok) return;

      const cart = await response.json();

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
