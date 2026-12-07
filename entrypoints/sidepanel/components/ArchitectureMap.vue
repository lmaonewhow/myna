<template>
  <details class="architecture">
    <summary>Architecture skeleton</summary>
    <ol>
      <li><strong>Vue components</strong> render projections and dispatch intent.</li>
      <li><strong>Pinia stores</strong> own UI state and subscribe to typed ports.</li>
      <li><strong>Domain reducer</strong> folds hub events without Chrome APIs.</li>
      <li><strong>Transport port</strong> defines the browser-independent boundary.</li>
      <li><strong>Chrome adapter</strong> converts that port to runtime Port calls.</li>
      <li><strong>Legacy system layer</strong> remains behind background/content wrappers while migration proceeds.</li>
    </ol>
  </details>
</template>
