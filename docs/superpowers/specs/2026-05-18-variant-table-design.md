# Multi-Variant Quick-Order Table Design

**Date:** 2026-05-18  
**Project:** Shopify Playground Theme  
**Scope:** Add a new `variant_table` block to `main-product.liquid` that displays all product variants in a table layout with live-sync quantity controls. Pressing `+` or `-` immediately adds/removes from the cart; the header cart counter and row totals update in real time. No separate "Add to Cart" button.

---

## 1. Overview

The `variant_table` block renders every product variant as a row in a responsive table. It serves as the primary add-to-cart interface, replacing the traditional single-variant quantity selector and buy button. Pressing `+` or `-` immediately syncs the cart quantity in real time; there is no separate "Add to Cart" button.

**Target:** Production-grade theme customization for Dawn-based themes.

---

## 2. Files

### New Files
- `snippets/product-variant-table.liquid` — Table markup, variant iteration, quantity inputs
- `assets/component-variant-table.css` — Table layout, mobile card fallback, spacing
- `assets/variant-table.js` — Custom element: per-variant live cart sync via AJAX, header counter updates, live totals

### Modified Files
- `sections/main-product.liquid` — Add `variant_table` block to schema + render case in block loop

### Unchanged Files
- `snippets/buy-buttons.liquid` — Preserved; table uses its own add-to-cart logic
- `assets/product-form.js` — Preserved; table handles its own form submission
- `assets/product-info.js` — Preserved

---

## 3. Table Structure

### Columns
1. **VARIANT**  
   - Variant featured image (48x48px, rounded corners)
   - Variant title (e.g., "White Marble / Large")
   - SKU (if available)

2. **QUANTITY**  
   - Minus button (`<button name="minus">`)
   - Number input (respects `quantity_rule.min`, `quantity_rule.max`, `quantity_rule.increment`)
   - Plus button (`<button name="plus">`)
   - Disabled state for sold-out/unavailable variants

3. **PRICE**  
   - Unit price (formatted with shop currency)
   - Compare-at price shown with strikethrough if on sale
   - Sale badge inline if applicable

4. **VARIANT TOTAL**  
   - Live-computed: `quantity × unit_price`
   - Updates instantly on quantity change
   - Formatted as currency

### Header Row
- Column labels: VARIANT | QUANTITY | PRICE | VARIANT TOTAL
- Border-bottom separator

### Footer
- No "Add to Cart" button (cart updates happen live per row)
- Error message container (hidden by default)
- Per-row inline validation for inventory limits or network errors

---

## 4. Responsive Behavior

### Desktop (>= 750px)
- True table layout with aligned columns
- Fixed column widths for consistency

### Mobile (< 750px)
- Each variant becomes a card/stacked layout
- Image + title on top, then quantity stepper, then price row, then total row
- Maintain visual hierarchy without horizontal scrolling

---

## 5. JavaScript Behavior (`variant-table.js`)

### Custom Element: `<variant-table>`

#### Event Listeners
- `click` on minus button → if qty > 0, POST `{quantity: current - 1}` to `/cart/change.js`, then refresh cart state
- `click` on plus button → POST `{quantity: current + 1}` to `/cart/add.js`, then refresh cart state
- `change` on quantity input → POST exact quantity to `/cart/change.js`, then refresh cart state

#### Methods
- `syncVariantQuantity(variantId, newQuantity)` — sends AJAX to Shopify cart API, handles success/error
- `updateRowFromCart(cart)` — after each cart API response, reads `cart.items` to find this variant's qty and updates the input + total
- `updateCartCount(cart)` — updates the header cart counter badge from `cart.item_count`
- `updateRowTotal(input, qty)` — reads qty and unit price, formats currency, updates DOM
- `formatMoney(cents)` — uses `Shopify.Currency.formatMoney()` if available, otherwise manual format

#### Error Handling
- **Network failure**: Show per-row inline error, allow retry on next click
- **Inventory exceeded**: Show per-row inline error (e.g., "Only X left"), revert input to last successful qty
- **Invalid qty (e.g. negative)**: Clamp to 0, silently correct
- **Cart API returns error**: Show inline error, do not update counter or total

---

## 6. Liquid Data Requirements

### Per Variant Row
```liquid
variant.id                    # for add-to-cart
variant.title                 # display name
variant.sku                   # SKU display
variant.price                 # unit price in cents
variant.compare_at_price      # for sale styling
variant.featured_media        # variant image
variant.available             # availability check
variant.quantity_rule.min     # input min
variant.quantity_rule.max     # input max (nullable)
variant.quantity_rule.increment # step value
```

### Product-Level
```liquid
product.variants              # iterate all variants
product.has_only_default_variant  # if true, show single row
```

---

## 7. Styling (`component-variant-table.css`)

### Key Classes
- `.variant-table` — wrapper, max-width, margin
- `.variant-table__header` — column labels, uppercase, letter-spacing
- `.variant-table__row` — per-variant row, flex/grid layout
- `.variant-table__cell` — individual cell padding
- `.variant-table__quantity` — stepper wrapper, flex alignment
- `.variant-table__total` — right-aligned, bold
- `.variant-table__image` — 48x48 variant image, border-radius
- `.variant-table--unavailable` — reduced opacity (0.5), disabled inputs
- `.variant-table__error` — error message styling, red color

### Mobile Overrides (< 750px)
- Hide table header
- Convert rows to card layout with `display: block` or CSS grid
- Stack columns vertically per variant

---

## 8. Accessibility

- Quantity buttons have `aria-label` (e.g., "Decrease quantity of White Marble")
- Number input has `aria-label` describing the variant
- Error messages use `role="alert"` and `aria-live="polite"`
- Keyboard navigable: tab through qty inputs, Enter/Space on buttons
- Focus states visible and consistent with theme

---

## 9. Integration with Theme Editor

### Block Schema (`main-product.liquid`)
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

### Block Loop
```liquid
{%- when 'variant_table' -%}
  {% render 'product-variant-table', block: block, product: product %}
```

### Merchant Workflow
1. Open product page in theme editor
2. Remove `quantity_selector` block
3. Remove `buy_buttons` block
4. Add `variant_table` block in desired position

---

## 10. Edge Cases

| Scenario | Behavior |
|---|---|
| Product has only default variant | Show single row |
| Variant sold out | Row disabled, opacity reduced, shows "Sold out" |
| Variant unavailable | Row disabled, shows "Unavailable" |
| Inventory < min qty | Row disabled, shows "Out of stock" |
| No image for variant | Show product featured image or placeholder |
| No SKU | SKU cell hidden |
| Cart AJAX fails | Show per-row error, revert qty to last known good value |
| Price is 0 | Show "$0.00" |

---

## 11. Performance Considerations

- Lazy-load variant images if possible (though typically small 48x48)
- Debounce quantity input updates (100ms) to avoid rapid re-renders
- Per-variant AJAX calls with debounce (300ms) to avoid rapid-fire requests
- CSS contained to new file; no global style pollution

---

## 12. Dependencies

- Shopify `Currency` object for money formatting (loaded by theme)
- `component-price.css` — may reference for sale/badge styling consistency
- Existing theme CSS variables for colors, spacing, typography

---

## 13. Testing Checklist

- [ ] Table renders correctly with 1 variant
- [ ] Table renders correctly with 10+ variants
- [ ] Quantity stepper respects min/max/increment
- [ ] Live total updates on qty change
- [ ] Plus button adds 1 to cart and updates header counter
- [ ] Minus button removes 1 from cart and updates header counter
- [ ] Typing a number directly sets exact cart quantity
- [ ] Cart state persists on page reload
- [ ] Sold-out variant row is disabled
- [ ] Mobile layout stacks correctly
- [ ] Error states display properly
- [ ] Keyboard navigation works
- [ ] Screen reader announces qty changes
- [ ] Theme editor allows block addition/removal

---

## 14. Approval

**Status:** Approved  
**Date:** 2026-05-18  
**Approved by:** User
