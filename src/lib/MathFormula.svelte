<script lang="ts">
  import katex from 'katex';

  interface Props {
    tex: string;
    size?: 'small' | 'normal' | 'large';
  }

  let { tex, size = 'normal' }: Props = $props();

  const html = $derived(
    katex.renderToString(`\\displaystyle ${tex}`, {
      displayMode: false,
      throwOnError: false,
      strict: 'ignore',
      trust: false,
    }),
  );
</script>

<span class="math-formula" class:math-formula--small={size === 'small'} class:math-formula--large={size === 'large'}>
  {@html html}
</span>

<style>
  .math-formula {
    display: inline-block;
    max-width: 100%;
    overflow-x: auto;
    overflow-y: hidden;
    vertical-align: middle;
    padding-block: var(--space-3xs);
    font-size: 1.0625rem;
    line-height: 1.25;
    color: var(--color-ink);
  }

  .math-formula--small {
    font-size: 0.9375rem;
  }

  .math-formula--large {
    font-size: 1.25rem;
  }

  .math-formula :global(.katex) {
    font-size: 1em;
  }
</style>
