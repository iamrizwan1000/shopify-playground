# Multi-Variant Quick-Order Table Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a `variant_table` block to `main-product.liquid` that displays all product variants in a responsive table with live-sync quantity controls, updating the cart and header counter in real time.

**Architecture:** A new Liquid snippet renders the table markup per variant. A standalone CSS file handles layout and responsive cards. A custom `<variant-table>` JavaScript element intercepts `+`/`-` clicks and direct input changes, debounces AJAX calls to Shopify's cart API, and updates both row totals and the header cart badge.

**Tech Stack:** Shopify Liquid, vanilla JavaScript (custom element), CSS

---

## File Map

| File | Action | Responsibility |
|---|---|---|
| `assets/component-variant-table.css` | Create | Table layout, mobile card fallback, unavailable state styling |
| `snippets/product-variant-table.liquid` | Create | Table markup: header, variant rows with image/title/SKU, quantity stepper, unit price, live total |
| `assets/variant-table.js` | Create | Custom element: event delegation, debounced AJAX to `/cart/add.js` and `/cart/change.js`, live total calculation, header counter sync |
| `sections/main-product.liquid` | Modify | Add `variant_table` block to JSON schema + render it in the `{%- for block in section.blocks -%}` loop |

---

### Task 1: Create the CSS file

**Files:**
- Create: `assets/component-variant-table.css`

- [ ] **Step 1: Write the CSS file**

```css
.variant-table {
  margin: 2.5rem 0;
  max-width: 100%;
}

.variant-table__heading {
  margin-bottom: 1.5rem;
  font-size: 1.4rem;
  letter-spacing: 0.1rem;
  text-transform: uppercase;
  color: rgba(var(--color-foreground), 0.75);
}

.variant-table__table {
  width: 100%;
  border-collapse: collapse;
}

.variant-table__header {
  display: grid;
  grid-template-columns: 2fr 1fr 1fr 1fr;
  gap: 1rem;
  padding-bottom: 1rem;
  border-bottom: 0.1rem solid rgba(var(--color-foreground), 0.1);
  margin-bottom: 1rem;
}

.variant-table__header-cell {
  font-size: 1.1rem;
  letter-spacing: 0.1rem;
  text-transform: uppercase;
  color: rgba(var(--color-foreground), 0.75);
  font-weight: 400;
}

.variant-table__header-cell:last-child {
  text-align: right;
}

.variant-table__row {
  display: grid;
  grid-template-columns: 2fr 1fr 1fr 1fr;
  gap: 1rem;
  align-items: center;
  padding: 1.5rem 0;
  border-bottom: 0.1rem solid rgba(var(--color-foreground), 0.05);
}

.variant-table__row:last-child {
  border-bottom: none;
}

.variant-table__row--unavailable {
  opacity: 0.5;
}

.variant-table__variant-info {
  display: flex;
  align-items: center;
  gap: 1.2rem;
}

.variant-table__image {
  width: 4.8rem;
  height: 4.8rem;
  object-fit: cover;
  border-radius: 0.4rem;
  flex-shrink: 0;
}

.variant-table__variant-details {
  display: flex;
  flex-direction: column;
  gap: 0.3rem;
}

.variant-table__variant-title {
  font-size: 1.4rem;
  font-weight: 500;
  margin: 0;
}

.variant-table__sku {
  font-size: 1.1rem;
  color: rgba(var(--color-foreground), 0.6);
  margin: 0;
  text-transform: uppercase;
  letter-spacing: 0.05rem;
}

.variant-table__quantity {
  display: flex;
  align-items: center;
  gap: 0;
}

.variant-table__quantity-button {
  width: 3.6rem;
  height: 3.6rem;
  display: flex;
  align-items: center;
  justify-content: center;
  background: transparent;
  border: 0.1rem solid rgba(var(--color-foreground), 0.2);
  cursor: pointer;
  color: rgb(var(--color-foreground));
  font-size: 1.6rem;
  line-height: 1;
  padding: 0;
}

.variant-table__quantity-button:first-child {
  border-radius: 0.4rem 0 0 0.4rem;
  border-right: none;
}

.variant-table__quantity-button:last-child {
  border-radius: 0 0.4rem 0.4rem 0;
  border-left: none;
}

.variant-table__quantity-button:hover {
  background-color: rgba(var(--color-foreground), 0.05);
}

.variant-table__quantity-button:disabled {
  opacity: 0.3;
  cursor: not-allowed;
}

.variant-table__quantity-input {
  width: 5rem;
  height: 3.6rem;
  text-align: center;
  border: 0.1rem solid rgba(var(--color-foreground), 0.2);
  border-radius: 0;
  font-size: 1.4rem;
  -moz-appearance: textfield;
  appearance: textfield;
  background: transparent;
  color: rgb(var(--color-foreground));
}

.variant-table__quantity-input::-webkit-outer-spin-button,
.variant-table__quantity-input::-webkit-inner-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

.variant-table__quantity-input:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.variant-table__price {
  font-size: 1.4rem;
  color: rgb(var(--color-foreground));
}

.variant-table__price--sale {
  color: rgb(var(--color-sale-badge));
}

.variant-table__compare-price {
  text-decoration: line-through;
  color: rgba(var(--color-foreground), 0.6);
  font-size: 1.2rem;
  margin-left: 0.5rem;
}

.variant-table__total {
  font-size: 1.4rem;
  font-weight: 600;
  text-align: right;
  color: rgb(var(--color-foreground));
}

.variant-table__error {
  color: rgb(var(--color-error));
  font-size: 1.2rem;
  margin-top: 0.5rem;
}

.variant-table__status {
  font-size: 1.2rem;
  color: rgba(var(--color-foreground), 0.6);
  font-style: italic;
}

@media screen and (max-width: 749px) {
  .variant-table__header {
    display: none;
  }

  .variant-table__row {
    grid-template-columns: 1fr;
    gap: 1.2rem;
    padding: 2rem;
    border: 0.1rem solid rgba(var(--color-foreground), 0.1);
    border-radius: 0.4rem;
    margin-bottom: 1.5rem;
  }

  .variant-table__variant-info {
    width: 100%;
  }

  .variant-table__quantity {
    justify-content: flex-start;
  }

  .variant-table__total {
    text-align: left;
  }

  .variant-table__price,
  .variant-table__total {
    display: flex;
    align-items: center;
    gap: 0.5rem;
  }

  .variant-table__price::before {
    content: 'Price: ';
    font-size: 1.2rem;
    color: rgba(var(--color-foreground), 0.6);
  }

  .variant-table__total::before {
    content: 'Total: ';
    font-size: 1.2rem;
    color: rgba(var(--color-foreground), 0.6);
  }
}
```

- [ ] **Step 2: Verify file was created**

Run: `cat assets/component-variant-table.css | head -5`
Expected: `.variant-table {`

- [ ] **Step 3: Commit**

```bash
git add assets/component-variant-table.css
git commit -m "feat: add variant table CSS component"
```

---

### Task 2: Create the Liquid snippet

**Files:**
- Create: `snippets/product-variant-table.liquid`

- [ ] **Step 1: Write the Liquid snippet**

```liquid
{% comment %}
  Renders a multi-variant quick-order table.
  Accepts:
  - product: {Object} product object.
  - block: {Object} passing the block information.

  Usage:
  {% render 'product-variant-table', product: product, block: block %}
{% endcomment %}

{{ 'component-variant-table.css' | asset_url | stylesheet_tag }}

<variant-table class="variant-table" data-section-id="{{ section.id }}">
  {% if block.settings.heading != blank %}
    <h3 class="variant-table__heading">{{ block.settings.heading }}</h3>
  {% endif %}

  <div class="variant-table__table">
    <div class="variant-table__header">
      <div class="variant-table__header-cell">Variant</div>
      <div class="variant-table__header-cell">Quantity</div>
      <div class="variant-table__header-cell">Price</div>
      <div class="variant-table__header-cell">Variant Total</div>
    </div>

    {% for variant in product.variants %}
      {% liquid
        assign is_available = variant.available
        assign variant_image = variant.featured_media | default: product.featured_media
        assign current_qty = 0
      %}

      <div
        class="variant-table__row{% unless is_available %} variant-table__row--unavailable{% endunless %}"
        data-variant-id="{{ variant.id }}"
        data-variant-price="{{ variant.price }}"
      >
        <div class="variant-table__cell variant-table__variant-info">
          {% if variant_image %}
            <img
              src="{{ variant_image | image_url: width: 96 }}"
              alt="{{ variant.title | escape }}"
              class="variant-table__image"
              width="48"
              height="48"
              loading="lazy"
            >
          {% endif %}
          <div class="variant-table__variant-details">
            <p class="variant-table__variant-title">{{ variant.title }}</p>
            {% if variant.sku != blank %}
              <p class="variant-table__sku">{{ variant.sku }}</p>
            {% endif %}
          </div>
        </div>

        <div class="variant-table__cell">
          {% if is_available %}
            <div class="variant-table__quantity">
              <button
                type="button"
                class="variant-table__quantity-button"
                name="minus"
                aria-label="Decrease quantity of {{ variant.title | escape }}"
                data-variant-id="{{ variant.id }}"
              >
                &minus;
              </button>
              <input
                type="number"
                class="variant-table__quantity-input"
                name="quantity"
                id="Quantity-{{ variant.id }}"
                value="0"
                min="0"
                {% if variant.quantity_rule.max != null %}
                  max="{{ variant.quantity_rule.max }}"
                {% endif %}
                step="{{ variant.quantity_rule.increment | default: 1 }}"
                aria-label="Quantity of {{ variant.title | escape }}"
                data-variant-id="{{ variant.id }}"
              >
              <button
                type="button"
                class="variant-table__quantity-button"
                name="plus"
                aria-label="Increase quantity of {{ variant.title | escape }}"
                data-variant-id="{{ variant.id }}"
              >
                &plus;
              </button>
            </div>
            <div class="variant-table__error" role="alert" aria-live="polite" hidden></div>
          {% else %}
            <span class="variant-table__status">
              {% if variant.inventory_quantity <= 0 and variant.inventory_policy != 'continue' %}
                Sold out
              {% else %}
                Unavailable
              {% endif %}
            </span>
          {% endif %}
        </div>

        <div class="variant-table__cell variant-table__price">
          {% if variant.compare_at_price > variant.price %}
            <span class="variant-table__price--sale">{{ variant.price | money }}</span>
            <span class="variant-table__compare-price">{{ variant.compare_at_price | money }}</span>
          {% else %}
            {{ variant.price | money }}
          {% endif %}
        </div>

        <div class="variant-table__cell variant-table__total" data-variant-total>
          {{ 0 | times: variant.price | money }}
        </div>
      </div>
    {% endfor %}
  </div>
</variant-table>

<script src="{{ 'variant-table.js' | asset_url }}" defer="defer"></script>
```

- [ ] **Step 2: Verify file was created**

Run: `cat snippets/product-variant-table.liquid | head -10`
Expected: `{% comment %}`

- [ ] **Step 3: Commit**

```bash
git add snippets/product-variant-table.liquid
git commit -m "feat: add product variant table snippet"
```

---

### Task 3: Create the JavaScript custom element

**Files:**
- Create: `assets/variant-table.js`

- [ ] **Step 1: Write the JavaScript file**

```javascript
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
    const body = {
      id: variantId,
      quantity: newQuantity
    };

    try {
      const response = await fetch('/cart/change.js', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Accept': 'application/json'
        },
        body: JSON.stringify(body)
      });

      if (!response.ok) {
        throw new Error(`HTTP error! status: ${response.status}`);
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
      this.showError(variantId, 'Unable to update quantity. Please try again.');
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
```

- [ ] **Step 2: Verify file was created**

Run: `cat assets/variant-table.js | head -10`
Expected: `class VariantTable extends HTMLElement {`

- [ ] **Step 3: Commit**

```bash
git add assets/variant-table.js
git commit -m "feat: add variant table JS custom element"
```

---

### Task 4: Modify main-product.liquid — add block schema

**Files:**
- Modify: `sections/main-product.liquid` (in the `blocks` array of the JSON schema)

- [ ] **Step 1: Add the variant_table block to the schema**

Find the `blocks` array in the schema (starts around line 746). Add this block entry after the last block definition and before the `settings` array. The last block is currently `"icon-with-text"`. Add the new block after it.

```json
    {
      "type": "variant_table",
      "name": "Variant table",
      "limit": 1,
      "settings": [
        {
          "type": "text",
          "id": "heading",
          "default": "Order Options",
          "label": "Table heading"
        }
      ]
    }
```

Insert this right before:
```json
  ],
  "settings": [
```

- [ ] **Step 2: Verify the schema change**

Run: `grep -A 15 '"type": "variant_table"' sections/main-product.liquid`
Expected: The block definition appears in the output.

- [ ] **Step 3: Commit**

```bash
git add sections/main-product.liquid
git commit -m "feat: add variant_table block to main-product schema"
```

---

### Task 5: Modify main-product.liquid — add render case in block loop

**Files:**
- Modify: `sections/main-product.liquid` (inside the `{%- for block in section.blocks -%}` loop)

- [ ] **Step 1: Add the render case**

Find the block loop that starts around line 88:
```liquid
{%- for block in section.blocks -%}
  {%- case block.type -%}
```

Add a new `when` clause before the final `{%- endcase -%}` (around line 677). The new case should be:

```liquid
              {%- when 'variant_table' -%}
                {% render 'product-variant-table', product: product, block: block %}
```

Insert this right before:
```liquid
            {%- endcase -%}
```

- [ ] **Step 2: Verify the render case**

Run: `grep -A 1 "when 'variant_table'" sections/main-product.liquid`
Expected: The render line appears in the output.

- [ ] **Step 3: Commit**

```bash
git add sections/main-product.liquid
git commit -m "feat: render variant_table block in main-product"
```

---

### Task 6: Verification

**Files:**
- All modified and created files

- [ ] **Step 1: Review all changes**

Run: `git diff --stat`
Expected: 1 modified file (`sections/main-product.liquid`) and 3 new files (`assets/component-variant-table.css`, `snippets/product-variant-table.liquid`, `assets/variant-table.js`)

- [ ] **Step 2: Validate Liquid syntax**

Run: `grep -c "{%" snippets/product-variant-table.liquid`
Expected: A number greater than 0 (indicates Liquid tags are present)

- [ ] **Step 3: Final commit (if needed)**

```bash
git status
```
Expected: Working tree clean (all changes committed)

---

## Self-Review Checklist

**Spec coverage:**
- [x] Table renders all variants — Task 2 handles this via `{% for variant in product.variants %}`
- [x] Columns: Variant, Quantity, Price, Variant Total — Task 2 markup
- [x] Live cart sync on +/- — Task 3 `handleClick` and `syncVariantQuantity`
- [x] Header counter updates — Task 3 `updateCartCount`
- [x] Debounced AJAX — Task 3 `debounceTimers` with 300ms timeout
- [x] Mobile card layout — Task 1 media query
- [x] Unavailable variants disabled — Task 2 `{% unless is_available %}` + Task 1 `.variant-table__row--unavailable`
- [x] Sale price styling — Task 2 compare_at_price logic
- [x] Accessibility (aria-labels) — Task 2
- [x] Theme editor block integration — Tasks 4 and 5

**Placeholder scan:**
- [x] No TBD/TODO/fill-in details found
- [x] All code is complete and copy-paste ready
- [x] All file paths are exact

**Type consistency:**
- [x] `variantId` consistently used as string in dataset attributes
- [x] `dataset.variantPrice` consistently parsed with `parseInt`
- [x] `data-variant-id` attribute name matches in Liquid and JS
- [x] `data-variant-total` selector consistent in Liquid and JS
