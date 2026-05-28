/**
 * cart-drawer.js
 * Ported from distinctive theme's app.js.
 * Contains only the utilities and custom elements required
 * by the cart-drawer: OverlayManager, PanelClose, CartDrawer,
 * CartRemove, FreeShipping.
 */

/* ─── Utilities ─────────────────────────────────────────────────────────── */

function debounce(fn, wait) {
  let t;
  return (...args) => {
    clearTimeout(t);
    t = setTimeout(() => fn.apply(this, args), wait);
  };
}

var dispatchCustomEvent = function dispatchCustomEvent(eventName) {
  var data = arguments.length > 1 && arguments[1] !== undefined ? arguments[1] : {};
  var detail = {
    detail: data
  };
  var event = new CustomEvent(eventName, data ? detail : null);
  document.dispatchEvent(event);
};

/* ─── OverlayManager ────────────────────────────────────────────────────── */

const OverlayManager = {
  stack: [],
  beforeCloseHandlers: new Map(),
  extraBodyClassMap: new Map(),
  cc: null,

  getCC() {
    if (!this.cc) {
      this.cc = document.querySelector('.click-capture');
    }
    return this.cc;
  },

  updateCCZIndex() {
    const cc = this.getCC();
    if (!cc) return;
    if (this.stack.length > 1) {
      const topPanel = this.stack[this.stack.length - 1];
      const topZ = parseInt(getComputedStyle(topPanel).zIndex, 10) || 90;
      cc.style.zIndex = topZ - 1;
    } else {
      cc.style.zIndex = '';
    }
  },

  open(panel, extraBodyClasses) {
    if (!panel) return;
    const index = this.stack.indexOf(panel);
    if (index > -1) this.stack.splice(index, 1);
    this.stack.push(panel);
    if (extraBodyClasses && extraBodyClasses.length) {
      this.extraBodyClassMap.set(panel, extraBodyClasses);
      document.body.classList.add(...extraBodyClasses);
    }
    panel.classList.add('active');
    panel.inert = false;
    document.body.classList.add('open-cc');
    this.updateCCZIndex();
    const closeBtn = panel.querySelector('.side-panel-close');
    if (closeBtn) closeBtn.focus();
    dispatchCustomEvent('panel:open', { panel });
  },

  close(panel) {
    if (!panel) return;
    const index = this.stack.indexOf(panel);
    if (index > -1) this.stack.splice(index, 1);
    const extraClasses = this.extraBodyClassMap.get(panel);
    if (extraClasses) {
      document.body.classList.remove(...extraClasses);
      this.extraBodyClassMap.delete(panel);
    }
    if (!this.stack.length) {
      document.body.classList.remove('open-cc');
    }
    this.updateCCZIndex();
    panel.classList.remove('active');
    panel.inert = true;
    dispatchCustomEvent('panel:closed', { panel });

    const handler = this.beforeCloseHandlers.get(panel);
    if (handler) handler();
  },

  closeLast() {
    const panel = this.stack[this.stack.length - 1];
    if (panel) this.close(panel);
  },

  registerBeforeClose(panel, handler) {
    this.beforeCloseHandlers.set(panel, handler);
  },

  isOpen(panel) {
    return this.stack.includes(panel);
  },

  hasOpen() {
    return this.stack.length > 0;
  }
};

/* ─── PanelClose (side-panel-close) ────────────────────────────────────── */

if (!customElements.get('side-panel-close')) {
  class PanelClose extends HTMLElement {

    constructor() {
      super();
      this.panel = this.closest('.side-panel');
    }

    connectedCallback() {
      const cc = document.querySelector('.click-capture');

      this.addEventListener('click', (e) => this.handleClose(e));
      this.addEventListener('keydown', (e) => this.handleClose(e));

      if (cc && !cc.dataset.overlayBound) {
        cc.dataset.overlayBound = '1';
        cc.addEventListener('click', () => OverlayManager.closeLast());
      }

      document.addEventListener('panel:close', () => OverlayManager.closeLast());
    }

    handleClose(e) {
      if (e.type === 'keydown' && e.code && e.code.toUpperCase() !== 'ENTER') return;
      if (this.panel) {
        OverlayManager.close(this.panel);
      } else {
        OverlayManager.closeLast();
      }
    }
  }
  customElements.define('side-panel-close', PanelClose);

  document.addEventListener('keyup', (e) => {
    if (e.code && e.code.toUpperCase() === 'ESCAPE') {
      dispatchCustomEvent('panel:close');
    }
  });
}

/* ─── CartDrawer (cart-drawer) ──────────────────────────────────────────── */

class CartDrawer extends HTMLElement {

  constructor() {
    super();
  }

  connectedCallback() {
    this.buttons = document.querySelectorAll('#cart-drawer-toggle');

    this.buttons.forEach((button) => {
      button.addEventListener('click', (e) => {
        e.preventDefault();
        OverlayManager.open(this, ['open-cart']);
        setTimeout(() => {
          window.dispatchEvent(new Event('resize'));
        });
        dispatchCustomEvent('cart-drawer:open');
      });
    });

    this.debouncedOnChange = debounce((event) => {
      this.onChange(event);
    }, 300);

    document.addEventListener('cart:refresh', (event) => {
      this.refresh();
    });

    this.addEventListener('change', this.debouncedOnChange.bind(this));

    this.notesToggle();
    this.discountToggle();
    this.termsCheckbox();
    this.updateFreeShipping();

    OverlayManager.registerBeforeClose(this, () => {
      let notes = this.querySelector('#mini-cart-note');
      let discount = this.querySelector('#mini-cart-discount');
      if (notes) notes.classList.remove('active');
      if (discount) discount.classList.remove('active');
    });
  }

  onChange(event) {
    if (event.target.classList.contains('qty')) {
      this.updateQuantity(event.target.dataset.index, event.target.value);
    }
  }

  getSectionsToRender() {
    return [{
      id: 'Cart-Drawer',
      section: 'cart-drawer',
      selector: '.cart-drawer-inner'
    },
    {
      id: 'cart-drawer-toggle',
      section: 'cart-bubble',
      selector: '.thb-item-count'
    }];
  }

  getSectionInnerHTML(html, selector) {
    if (!html) return '';
    const element = new DOMParser()
      .parseFromString(html, 'text/html')
      .querySelector(selector);
    return element ? element.innerHTML : '';
  }

  termsCheckbox() {
    let terms_checkbox = this.querySelector('#CartDrawerTerms'),
      checkout_button = this.querySelector('.button.checkout');

    if (terms_checkbox && checkout_button) {
      terms_checkbox.setCustomValidity(theme.strings.requiresTerms);
      checkout_button.addEventListener('click', function (e) {
        if (!terms_checkbox.checked) {
          terms_checkbox.reportValidity();
          terms_checkbox.focus();
          e.preventDefault();
        }
      });
    }
  }

  notesToggle() {
    let notes_toggle = this.querySelector('#order-note-toggle');
    let notes_content = this.querySelector('#mini-cart-note');

    if (!notes_toggle || !notes_content) {
      return;
    }

    notes_toggle.addEventListener('click', (event) => {
      notes_content.classList.add('active');
    });
    notes_content.querySelectorAll('.button, .order-note-toggle__content-overlay').forEach((el) => {
      el.addEventListener('click', (event) => {
        notes_content.classList.remove('active');
        this.saveNotes();
      });
    });
  }

  discountToggle() {
    let discount_toggle = this.querySelector('#discount-toggle');
    let discount_content = this.querySelector('#mini-cart-discount');

    if (!discount_toggle || !discount_content) {
      return;
    }

    discount_toggle.addEventListener('click', (event) => {
      discount_content.classList.add('active');
    });
    discount_content.querySelectorAll('.discount-toggle__content-overlay').forEach((el) => {
      el.addEventListener('click', (event) => {
        discount_content.classList.remove('active');
      });
    });
  }

  saveNotes() {
    const base_url = (window.theme && window.theme.routes && window.theme.routes.cart_update_url) ? window.theme.routes.cart_update_url : '/cart/update';
    const url = base_url.split('?')[0].replace(/\.js$/, '') + '.js';
    fetch(`${url}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': `application/json`
      },
      body: JSON.stringify({
        'note': document.getElementById('mini-cart__notes').value
      })
    });
  }

  updateFreeShipping() {
    const free_shipping = this.querySelector('.free-shipping');

    if (free_shipping) {
      let amount_text = free_shipping.querySelector('.free-shipping--text span');
      let total = parseInt(free_shipping.dataset.cartTotal, 10);
      let minimum = Math.round(parseInt(free_shipping.dataset.minimum, 10) * (Shopify.currency.rate || 1));
      let percentage = 1;

      if (total < minimum) {
        percentage = total / minimum;

        if (amount_text) {
          let remaining = minimum - total,
            format = window.theme.moneyFormat || "${{amount}}";
          amount_text.innerHTML = formatMoney(remaining, format);
        }
      }

      free_shipping.style.setProperty('--percentage', percentage);
    }
  }

  updateQuantity(line, quantity) {
    this.querySelector(`#CartDrawerItem-${line}`)?.classList.add('thb-loading');
    const body = JSON.stringify({
      line: parseInt(line, 10),
      quantity: parseInt(quantity, 10),
      sections: this.getSectionsToRender().map((section) => section.section).join(','),
      sections_url: window.location.pathname
    });

    dispatchCustomEvent('line-item:change:start', {
      quantity: quantity
    });
    const base_url = (window.theme && window.theme.routes && window.theme.routes.cart_change_url) ? window.theme.routes.cart_change_url : '/cart/change';
    const url = base_url.split('?')[0].replace(/\.js$/, '') + '.js';
    fetch(`${url}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': `application/json`,
        'X-Requested-By': 'CartDrawer'
      },
      ...{
        body
      }
    })
      .then((response) => {
        return response.text();
      })
      .then((state) => {
        const parsedState = JSON.parse(state);
        let sectionsUpdated = false;

        this.getSectionsToRender().forEach((section => {
          const elementToReplace = document.getElementById(section.id).querySelector(section.selector) || document.getElementById(section.id);

          if (parsedState.sections && parsedState.sections[section.section]) {
            sectionsUpdated = true;
            const newHTML = this.getSectionInnerHTML(parsedState.sections[section.section], section.selector);

            // Preserve loaded recommendations
            const oldRecs = elementToReplace.querySelector('product-recommendations.product-recommendations--loaded');

            elementToReplace.innerHTML = newHTML;

            if (oldRecs) {
              const newRecs = elementToReplace.querySelector('product-recommendations');
              if (newRecs) newRecs.replaceWith(oldRecs);
            }

            if (section.selector === '.thb-item-count') {
              document.querySelectorAll('.thb-item-count').forEach((el) => {
                if (el !== elementToReplace) el.innerHTML = newHTML;
              });
            }
          }
        }));

        // Fallback: if Shopify didn't return sections, force a section refresh
        if (!sectionsUpdated) {
          console.warn('[CartDrawer] Sections missing from /cart/change.js response — falling back to refresh()');
          return this.refresh();
        }

        this.notesToggle();
        this.discountToggle();
        this.termsCheckbox();
        this.updateFreeShipping();
        dispatchCustomEvent('line-item:change:end', {
          quantity: quantity,
          cart: parsedState
        });

        if (this.querySelector(`#CartDrawerItem-${line}`)) {
          this.querySelector(`#CartDrawerItem-${line}`).classList.remove('thb-loading');
        }
      })
      .catch((error) => {
        console.error('Cart update failed:', error);
        const item = this.querySelector(`#CartDrawerItem-${line}`);
        if (item) item.classList.remove('thb-loading');
        dispatchCustomEvent('line-item:change:error', { error });
      });
  }

  refresh() {
    let sections = 'cart-drawer,cart-bubble';
    return fetch(`${window.location.pathname}?sections=${sections}`, {
      headers: {
        'X-Requested-By': 'CartDrawer'
      }
    })
      .then((response) => {
        return response.text();
      })
      .then((state) => {
        const parsedState = JSON.parse(state);

        this.getSectionsToRender().forEach((section => {
          const elementToReplace = document.getElementById(section.id).querySelector(section.selector) || document.getElementById(section.id);

          if (parsedState[section.section]) {
            const newHTML = this.getSectionInnerHTML(parsedState[section.section], section.selector);

            // Preserve loaded recommendations
            const oldRecs = elementToReplace.querySelector('product-recommendations.product-recommendations--loaded');

            elementToReplace.innerHTML = newHTML;

            if (oldRecs) {
              const newRecs = elementToReplace.querySelector('product-recommendations');
              if (newRecs) newRecs.replaceWith(oldRecs);
            }

            if (section.selector === '.thb-item-count') {
              document.querySelectorAll('.thb-item-count').forEach((el) => {
                if (el !== elementToReplace) el.innerHTML = newHTML;
              });
            }
          }
        }));

        this.notesToggle();
        this.discountToggle();
        this.termsCheckbox();
        this.updateFreeShipping();
        this.hideSkeleton();
      })
      .catch((error) => {
        console.error('Cart refresh failed:', error);
        this.hideSkeleton();
      });
  }

  showSkeleton() {
    if (this.dataset.showSkeleton !== 'true') return;
    this.classList.add('is-loading');
    const skeleton = this.querySelector('.cart-drawer-skeleton');
    if (skeleton) skeleton.setAttribute('aria-hidden', 'false');
  }

  hideSkeleton() {
    this.classList.remove('is-loading');
    const skeleton = this.querySelector('.cart-drawer-skeleton');
    if (skeleton) skeleton.setAttribute('aria-hidden', 'true');
  }
}
customElements.define('cart-drawer', CartDrawer);

/* ─── CartRemove (cart-remove) ──────────────────────────────────────────── */

if (!customElements.get('cart-remove')) {
  class CartRemove extends HTMLElement {
    connectedCallback() {
      this.addEventListener('click', this.onClickHandler.bind(this));
    }
    onClickHandler(event) {
      event.preventDefault();
      const index = this.dataset.index;
      const cartDrawer = this.closest('cart-drawer');
      
      // Optimistic UI: Fade out item instantly
      const itemEl = this.closest('.product-cart-item');
      if (itemEl) {
        itemEl.style.transition = 'opacity 0.2s ease-in-out';
        itemEl.style.opacity = '0.4';
        itemEl.style.pointerEvents = 'none';
      }

      if (cartDrawer) {
        cartDrawer.updateQuantity(index, 0);
      } else {
        document.dispatchEvent(new CustomEvent('cart:remove', { detail: { index } }));
      }
    }
  }
  customElements.define('cart-remove', CartRemove);
}

/* ─── FreeShipping (free-shipping) ─────────────────────────────────────── */

if (!customElements.get('free-shipping')) {
  class FreeShipping extends HTMLElement {
    constructor() {
      super();
    }
    connectedCallback() {
      let amount_text = this.querySelector('.free-shipping--text span');
      let total = parseInt(this.dataset.cartTotal, 10);
      let minimum = Math.round(parseInt(this.dataset.minimum, 10) * (Shopify.currency.rate || 1));
      let percentage = 1;
      this.remainingText = this.querySelector('.free-shipping--text-remaining');
      this.fullText = this.querySelector('.free-shipping--text-full');

      if (total < minimum) {
        percentage = total / minimum;

        if (amount_text) {
          let remaining = minimum - total,
            format = window.theme.moneyFormat || "${{amount}}";
          amount_text.innerHTML = formatMoney(remaining, format);
        }
        this.remainingText.style.display = 'block';
        this.fullText.style.display = 'none';
      } else {
        this.remainingText.style.display = 'none';
        this.fullText.style.display = 'block';
      }

      this.style.setProperty('--percentage', percentage);
    }
  }
  customElements.define('free-shipping', FreeShipping);
}

/* ─── slide-show (lightweight, no Flickity dependency) ─────────────────── */
/* Uses native CSS scroll-snap. Responds to prev/next button clicks.         */

if (!customElements.get('slide-show')) {
  class SlideShow extends HTMLElement {
    connectedCallback() {
      this._slides = Array.from(this.querySelectorAll('.carousel__slide'));
      if (this._slides.length < 2) return;

      this._index = 0;

      /* Wire external prev/next buttons (rendered in the heading) or wrapper */
      const wrapper = this.closest('.product-recommendations') || this.closest('.cart-drawer--carousel-wrapper') || this;
      const prev = wrapper.querySelector('.flickity-prev');
      const next = wrapper.querySelector('.flickity-next');
      
      if (prev) prev.addEventListener('click', () => this._move(-1));
      if (next) next.addEventListener('click', () => this._move(1));
    }

    _move(dir) {
      const count = this._slides.length;
      this._index = (this._index + dir + count) % count;
      this._slides[this._index].scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'start' });
    }
  }
  customElements.define('slide-show', SlideShow);
}

/* ─── product-recommendations ───────────────────────────────────────────── */
/* Fetches the section from Shopify's Recommendations API (data-url) and     */
/* injects its inner HTML, then activates the slide-show.                    */

if (!customElements.get('product-recommendations')) {
  class ProductRecommendations extends HTMLElement {
    connectedCallback() {
      const url = this.dataset.url;
      if (!url) return;

      fetch(url)
        .then(r => r.text())
        .then(html => {
          const doc = new DOMParser().parseFromString(html, 'text/html');
          const recs = doc.querySelector('product-recommendations');
          if (recs && recs.innerHTML.trim().length) {
            this.innerHTML = recs.innerHTML;
          }
          this.classList.add('product-recommendations--loaded');
          /* Trigger resize so lazy images can calculate dimensions */
          window.dispatchEvent(new Event('resize'));
        })
        .catch(() => {});
    }
  }
  customElements.define('product-recommendations', ProductRecommendations);
}

/* ─── Quantity Input (quantity-selector) ────────────────────────────────── */

if (!customElements.get('quantity-selector')) {
  class QuantityInput extends HTMLElement {
    constructor() {
      super();
      this.input = this.querySelector('.qty');
      this.step = this.input.getAttribute('step') || 1;
      this.changeEvent = new Event('change', {
        bubbles: true
      });
      this.subtract = this.querySelector('.minus');
      this.add = this.querySelector('.plus');

      if (this.subtract) this.subtract.addEventListener('click', () => this.change_quantity(-1 * this.step));
      if (this.add) this.add.addEventListener('click', () => this.change_quantity(1 * this.step));
    }
    connectedCallback() {
      this.classList.add('buttons_added');
      this.validateQtyRules();
    }
    change_quantity(change) {
      let quantity = Number(this.input.value);
      if (isNaN(quantity)) quantity = 1;

      if (this.input.getAttribute('min') > (quantity + change)) {
        return;
      }
      if (this.input.getAttribute('max')) {
        if (this.input.getAttribute('max') < (quantity + change)) {
          return;
        }
      }
      quantity += change;
      quantity = Math.max(quantity, 1);
      this.input.value = quantity;
      this.input.dispatchEvent(this.changeEvent);
      this.validateQtyRules();

      // Optimistic UI: Instant Price Update
      const itemEl = this.closest('.product-cart-item');
      if (itemEl && typeof formatMoney === 'function') {
        const unitPrice = parseInt(itemEl.dataset.unitPrice, 10);
        if (!isNaN(unitPrice)) {
          const priceDisplay = itemEl.querySelector('.price ins .amount') || itemEl.querySelector('.price > span.amount');
          if (priceDisplay) {
            const format = (window.theme && window.theme.moneyFormat) ? window.theme.moneyFormat : '${{amount}}';
            priceDisplay.innerHTML = formatMoney(unitPrice * quantity, format);
          }
        }
      }
    }
    validateQtyRules() {
      const value = parseInt(this.input.value);
      if (this.input.min && this.subtract) {
        const min = parseInt(this.input.min);
        this.subtract.classList.toggle('disabled', value <= min);
      }
      if (this.input.max && this.add) {
        const max = parseInt(this.input.max);
        this.add.classList.toggle('disabled', value >= max);
      }
    }
  }
  customElements.define('quantity-selector', QuantityInput);
}

/* ─── formatMoney helper ────────────────────────────────────────────────── */

function formatMoney(cents, format) {
  if (typeof cents === 'string') cents = cents.replace('.', '');
  let value = '';
  const placeholderRegex = /\{\{\s*(\w+)\s*\}\}/;
  const formatString = format || '${{amount}}';

  function defaultOption(opt, def) {
    return typeof opt === 'undefined' ? def : opt;
  }

  function formatWithDelimiters(number, precision, thousands, decimal) {
    precision = defaultOption(precision, 2);
    thousands = defaultOption(thousands, ',');
    decimal = defaultOption(decimal, '.');

    if (isNaN(number) || number == null) return 0;

    number = (number / 100.0).toFixed(precision);

    const parts = number.split('.');
    const dollarsAmount = parts[0].replace(/(\d)(?=(\d\d\d)+(?!\d))/g, `$1${thousands}`);
    const centsAmount = parts[1] ? decimal + parts[1] : '';

    return dollarsAmount + centsAmount;
  }

  switch (formatString.match(placeholderRegex)[1]) {
    case 'amount':
      value = formatWithDelimiters(cents, 2);
      break;
    case 'amount_no_decimals':
      value = formatWithDelimiters(cents, 0);
      break;
    case 'amount_with_comma_separator':
      value = formatWithDelimiters(cents, 2, '.', ',');
      break;
    case 'amount_no_decimals_with_comma_separator':
      value = formatWithDelimiters(cents, 0, '.', ',');
      break;
  }

  return formatString.replace(placeholderRegex, value);
}

/* ─── Cart API Interceptor ──────────────────────────────────────────────── */
/* Intercepts add-to-cart calls (both jQuery $.post and native fetch) and    */
/* opens the cart drawer instead of redirecting to /cart.                    */
/* Also watches /cart/change, /cart/update, /cart/clear to keep drawer fresh.*/

(function () {
  const CART_ADD_PATTERN = /\/cart\/add/;
  const CART_ENDPOINTS = [
    '/cart/add',
    '/cart/add.js',
    '/cart/change',
    '/cart/change.js',
    '/cart/update',
    '/cart/update.js',
    '/cart/clear',
    '/cart/clear.js'
  ];

  function isCartUrl(url) {
    if (!url || typeof url !== 'string') return false;
    return CART_ENDPOINTS.some((endpoint) => url.indexOf(endpoint) > -1);
  }

  function refreshCartUI() {
    const cartDrawer = document.getElementById('Cart-Drawer');
    if (cartDrawer && typeof cartDrawer.refresh === 'function') {
      cartDrawer.refresh();
    }
    document.dispatchEvent(new CustomEvent('cart:refresh', { bubbles: true }));
  }

  function openDrawerAfterAdd() {
    const drawer = document.querySelector('cart-drawer');
    if (!drawer) return;

    /* Show skeleton only if merchant enabled it, then open & refresh */
    drawer.showSkeleton();
    OverlayManager.open(drawer, ['open-cart']);
    dispatchCustomEvent('cart-drawer:open');
    drawer.refresh();
  }

  /* ── jQuery $.post / $.ajax interceptor ─────────────────────────────── */
  /* Debut's theme.js uses jQuery.post('/cart/add.js', ...).done(redirect). */
  /* We intercept at the ajaxSuccess level and prevent the redirect by      */
  /* overriding the prototype method once jQuery + theme are ready.         */
  function patchJqueryAddToCart() {
    if (typeof theme === 'undefined' || !theme.Product) return;

    const proto = theme.Product.prototype;
    if (proto && proto._addItemToCart && !proto._addItemToCart._patched) {
      const original = proto._addItemToCart;
      proto._addItemToCart = function (data) {
        const self = this;
        jQuery.post({
          url: '/cart/add.js',
          data: jQuery(data).serialize(),
          dataType: 'json'
        })
          .done(function () {
            openDrawerAfterAdd();
          })
          .fail(function (response) {
            self._showErrorMessage(response.responseJSON.description);
          });
      };
      proto._addItemToCart._patched = true;
    }
  }

  /* ── Native fetch interceptor ────────────────────────────────────────── */
  const _fetch = window.fetch;
  window.fetch = function () {
    const url = arguments[0];
    const opts = arguments[1] || {};
    const urlStr = url instanceof Request ? url.url : url;
    const promise = _fetch.apply(this, arguments);

    // Skip intercepting requests made by the drawer itself to prevent infinite loops / double fetches
    function getHeader(headers, name) {
      if (!headers) return null;
      if (headers instanceof Headers) return headers.get(name);
      if (typeof headers.get === 'function') return headers.get(name);
      return headers[name];
    }
    const isFromDrawer = getHeader(opts.headers, 'X-Requested-By') === 'CartDrawer';

    if (CART_ADD_PATTERN.test(urlStr) && !isFromDrawer) {
      promise.then(function (response) {
        if (response.ok) openDrawerAfterAdd();
      });
    }

    if (isCartUrl(urlStr) && !isFromDrawer) {
      promise
        .then((response) => response.clone())
        .then((clone) => {
          if (clone.ok) refreshCartUI();
        })
        .catch(() => {});
    }

    return promise;
  };

  /* ── XMLHttpRequest interceptor ──────────────────────────────────────── */
  const originalOpen = XMLHttpRequest.prototype.open;
  const originalSend = XMLHttpRequest.prototype.send;

  XMLHttpRequest.prototype.open = function (method, url) {
    this._isCartRequest = isCartUrl(url);
    return originalOpen.apply(this, arguments);
  };

  XMLHttpRequest.prototype.send = function () {
    if (this._isCartRequest) {
      const self = this;
      const onLoadEnd = function () {
        if (self.status >= 200 && self.status < 300) {
          refreshCartUI();
        }
        self.removeEventListener('loadend', onLoadEnd);
      };
      this.addEventListener('loadend', onLoadEnd);
    }
    return originalSend.apply(this, arguments);
  };

  /* Patch jQuery after DOM + scripts are ready */
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', patchJqueryAddToCart);
  } else {
    /* Scripts are deferred — wait one tick for theme.js to init */
    setTimeout(patchJqueryAddToCart, 0);
  }
  /* Extra safety: also patch on the window load event */
  window.addEventListener('load', patchJqueryAddToCart, { once: true });
})();
