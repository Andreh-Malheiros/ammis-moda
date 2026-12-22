/**
 * AMMIS MODA — Smart Variant Select
 * ------------------------------------
 * Comportamento implementado:
 *
 *  1. SELEÇÃO LIVRE
 *     Todas as opções continuam clicáveis. O tamanho aparece riscado quando
 *     está esgotado na cor escolhida; a cor, só quando não há nenhum tamanho.
 *
 *  2. BADGE CONTEXTUAL
 *     A tag de estoque atualiza dinamicamente com mensagens inteligentes:
 *       - "Em estoque"
 *       - "Esgotado"                               → sem estoque em nenhuma combinação
 *       - "Tamanho 44 esgotado em OFF WHITE."      → seguido de onde há estoque:
 *         "Disponível em MADEIRA." ou "Tamanhos disponíveis: 34, 36."
 *
 *  Arquitetura respeitada:
 *    - Sem modificação de arquivos existentes além dos instruídos
 *    - Sem novos custom elements
 *    - Opera via listener bubbling no document, após o onVariantChange nativo
 *    - Compatível com variant-radios e variant-selects do tema AMMIS
 */

(function () {
  'use strict';

  /* ---------------------------------------------------------------------- */
  /* CONFIGURAÇÃO                                                            */
  /* ---------------------------------------------------------------------- */

  /** Seletores dos custom elements de variante do tema AMMIS */
  const VARIANT_CONTAINER = 'variant-radios, variant-selects';

  /** Seletor dos grupos de opção (fieldsets com os radios) */
  const OPTION_WRAPPER = '.product-form__controls';

  /** Data-attribute no elemento da badge de estoque */
  const BADGE_ATTR = 'data-stock-badge';

  /* ---------------------------------------------------------------------- */
  /* MENSAGENS                                                               */
  /* ---------------------------------------------------------------------- */

  const MSG = {
    inStock:        'Em estoque',
    outOfStock:     'Esgotado',
    sizeSoldOut:    (size, color) => `Tamanho ${size} esgotado${color ? ` em ${color}` : ''}.`,
    inColors:       (colors) => ` Disponível em ${colors}.`,
    inSizes:        (sizes)  => ` Tamanhos disponíveis: ${sizes}.`,
  };

  /* ---------------------------------------------------------------------- */
  /* HELPERS                                                                 */
  /* ---------------------------------------------------------------------- */

  /** Lê o JSON de variantes embutido pelo Liquid no container */
  function getVariants(container) {
    try {
      return JSON.parse(
        container.querySelector('[type="application/json"]').textContent
      );
    } catch (_) {
      return [];
    }
  }

  /** Retorna os valores atualmente selecionados em cada fieldset */
  function getSelections(container) {
    return getOptionGroups(container).map((group) =>
      group.wrapper.querySelector('input[type="radio"]:checked')?.value || ''
    );
  }

  function getOptionGroups(container) {
    return Array.from(container.querySelectorAll(OPTION_WRAPPER))
      .map((wrapper, index) => ({
        wrapper,
        index: Number(wrapper.dataset.optionPosition || index + 1) - 1,
        name: normalizeOptionName(wrapper.dataset.optionName || ''),
      }))
      .sort((a, b) => a.index - b.index);
  }

  function normalizeOptionName(name) {
    return name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase();
  }

  function getOptionIndex(groups, pattern, fallback) {
    const group = groups.find((item) => pattern.test(item.name));
    return group ? group.index : fallback;
  }

  function getAvailableValuesInDisplayOrder(group, variants, position) {
    const availableValues = new Set(
      variants
        .filter((variant) => variant.available)
        .map((variant) => variant[`option${position + 1}`])
    );
    const displayedValues = Array.from(
      group.wrapper.querySelectorAll('input[type="radio"]')
    ).map((input) => input.value);

    return unique(displayedValues.filter((value) => availableValues.has(value)));
  }

  /** Encontra a variante que corresponde exatamente às seleções atuais */
  function findVariant(variants, selections) {
    return variants.find((v) =>
      selections.every((val, i) => v[`option${i + 1}`] === val)
    ) || null;
  }

  /** Retorna valores únicos de um array */
  function unique(arr) {
    return [...new Set(arr)];
  }

  /* ---------------------------------------------------------------------- */
  /* 1. CORREÇÃO DOS ESTADOS DISABLED                                        */
  /* ---------------------------------------------------------------------- */

  /**
   * Executa APÓS o updateVariantStatuses nativo (que usa lógica de estoque).
   * Risca os tamanhos esgotados na cor escolhida e as cores sem nenhum estoque.
   */
  function fixDisabledStates(container) {
    const variants = getVariants(container);
    if (!variants.length) return;

    const groups = getOptionGroups(container);
    const colorGroup = groups.find(({ name }) => /\b(cor|color)\b/.test(name));
    const selectedColor = colorGroup?.wrapper.querySelector('input[type="radio"]:checked')?.value;

    groups.forEach((group) => {
      const { wrapper, index } = group;
      const pos = index + 1;
      const matchesColor = (v) =>
        !selectedColor || group === colorGroup || v[`option${colorGroup.index + 1}`] === selectedColor;

      wrapper.querySelectorAll('input[type="radio"]').forEach((input) => {
        const val = input.getAttribute('value');
        const inStock = variants.filter((v) => v.available && v[`option${pos}`] === val);
        input.classList.toggle('disabled', !inStock.length);
        input.classList.toggle('sold-out-in-color', inStock.length > 0 && !inStock.some(matchesColor));
      });
    });
  }

  /* ---------------------------------------------------------------------- */
  /* 2. ATUALIZAÇÃO DA BADGE DE ESTOQUE                                      */
  /* ---------------------------------------------------------------------- */

  function updateStockBadge(container) {
    const sectionId = container.dataset.section;
    const badge = document.querySelector(`[${BADGE_ATTR}="${sectionId}"]`);
    if (!badge) return;

    const variants = getVariants(container);
    if (!variants.length) return;

    const selections = getSelections(container);
    if (!selections.length) return;

    const variant  = findVariant(variants, selections);
    let text, inStock;

    /* ── Combinação existe e tem estoque ── */
    if (variant && variant.available) {
      text    = MSG.inStock;
      inStock = true;

    /* ── Combinação existe mas sem estoque OU não existe ── */
    } else {
      inStock = false;

      if (selections.length >= 2) {
        const optionGroups = getOptionGroups(container);
        const colorIndex = getOptionIndex(optionGroups, /\b(cor|color)\b/, selections.length - 1);
        const sizeIndex = getOptionIndex(optionGroups, /\b(tamanho|size|numeracao)\b/, 0);
        const colorVal = selections[colorIndex];
        const sizeVal = selections[sizeIndex];
        const colorPosition = colorIndex + 1;
        const sizePosition = sizeIndex + 1;
        const colorGroup = optionGroups.find((group) => group.index === colorIndex);
        const sizeGroup = optionGroups.find((group) => group.index === sizeIndex);

        // Tamanhos que têm ESTA cor disponível (com estoque)
        const sizesWithColor = getAvailableValuesInDisplayOrder(
          sizeGroup,
          variants.filter((variant) => variant[`option${colorPosition}`] === colorVal),
          sizeIndex
        );

        // Cores que têm ESTE tamanho disponível (com estoque)
        const colorsInSize = getAvailableValuesInDisplayOrder(
          colorGroup,
          variants.filter((variant) => variant[`option${sizePosition}`] === sizeVal),
          colorIndex
        );
        const hasManyColors = colorGroup.wrapper.querySelectorAll('input[type="radio"]').length > 1;

        if (!sizesWithColor.length && !colorsInSize.length) {
          text = MSG.outOfStock;
        } else {
          text = MSG.sizeSoldOut(sizeVal, hasManyColors ? colorVal : '');
          text += colorsInSize.length
            ? MSG.inColors(colorsInSize.join(', '))
            : MSG.inSizes(sizesWithColor.join(', '));
        }

      } else {
        // Produto com única opção
        text = MSG.outOfStock;
      }
    }

    badge.textContent = text;
    badge.className   = `stock-badge ${inStock ? 'stock-badge--in-stock' : 'stock-badge--out-of-stock'}`;
  }

  /* ---------------------------------------------------------------------- */
  /* INICIALIZAÇÃO                                                           */
  /* ---------------------------------------------------------------------- */

  function init() {
    document.querySelectorAll(VARIANT_CONTAINER).forEach((container) => {
      if (container.querySelector('[type="application/json"]')) fixDisabledStates(container);
    });
    /**
     * Listener em nível de documento, fase de bubbling.
     * Isso garante que o onVariantChange nativo (registrado no constructor
     * do custom element) já executou toda sua lógica síncrona antes de
     * corrigirmos os estados e atualizar a badge.
     *
     * O setTimeout(0) cede o fio de execução para que quaisquer micro-tasks
     * pendentes do handler original terminem antes das nossas correções.
     */
    document.addEventListener(
      'change',
      function (e) {
        const container = e.target.closest(VARIANT_CONTAINER);
        if (!container) return;

        setTimeout(function () {
          fixDisabledStates(container);
          updateStockBadge(container);
        }, 0);
      },
      false
    );
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

  // Re-inicializa ao recarregar seções no editor do Shopify
  document.addEventListener('shopify:section:load', function () {
    setTimeout(init, 300);
  });

})();
