// The officer at the desk. Drawn by hand as SVG, so every part can move on its own.
// images/panda.svg is the same head, for the README and the browser tab.

export const panda = `
<svg viewBox="0 0 260 236">
  <style>
    .p-black { fill: #20262c } .p-white { fill: #fffef9; stroke: #20262c; stroke-width: 4 }
    .p-cap { fill: #2b4c8c; stroke: #20262c; stroke-width: 4; stroke-linejoin: round }
    .p-head { transform-origin: 122px 150px; animation: p-nod 5.5s ease-in-out infinite }
    .p-ear { transform-origin: 72px 62px; animation: p-ear 6.3s infinite }
    .p-lid { transform-box: fill-box; transform-origin: center; animation: p-blink 4.7s infinite }
    .p-arm { transform-origin: 184px 176px; transform: rotate(-16deg) }
    .p-arm.down { animation: p-stamp .5s ease-in }
    @keyframes p-nod { 50% { transform: rotate(-2.2deg) translateY(1.5px) } }
    @keyframes p-ear { 0%, 91%, 97%, 100% { transform: none } 94% { transform: rotate(-13deg) } }
    @keyframes p-blink { 0%, 94%, 100% { transform: none } 97% { transform: scaleY(.08) } }
    @keyframes p-stamp { 25% { transform: rotate(-34deg) } 60%, 72% { transform: rotate(7deg) } }
  </style>
  <path class="p-black" d="M62 236c-8-50 14-88 60-88s70 36 66 88z"/>
  <path class="p-white" d="M88 238c-3-34 8-60 35-60s38 26 35 60z"/>
  <g class="p-head">
    <path class="p-black p-ear" d="M48 66c-10-22 3-39 21-37 15 2 24 14 21 30L62 84z"/>
    <path class="p-black" d="M196 66c10-22-2-39-20-37-15 2-25 13-22 30l28 25z"/>
    <path class="p-white" d="M122 42c44-1 74 25 75 62 1 38-30 60-76 60s-75-23-74-60c1-37 31-61 75-62z"/>
    <path class="p-black" d="M98 90c12 6 9 26-3 36-10 8-25 6-27-6-2-15 17-36 30-30z"/>
    <path class="p-black" d="M147 90c-12 6-9 26 3 36 10 8 25 6 27-6 1-15-18-36-30-30z"/>
    <g class="p-lid"><circle cx="90" cy="106" r="8.5" fill="#fffef9"/><circle class="p-pupil" cx="91" cy="107" r="4.6" fill="#20262c"/></g>
    <g class="p-lid"><circle cx="155" cy="106" r="8.5" fill="#fffef9"/><circle class="p-pupil" cx="154" cy="107" r="4.6" fill="#20262c"/></g>
    <path class="p-black" d="M112 126c6-4 15-4 21 0 2 6-6 12-10 12s-13-6-11-12z"/>
    <path d="M123 137c0 9-9 12-16 8m16-8c0 9 9 12 16 8" fill="none" stroke="#20262c" stroke-width="3.6" stroke-linecap="round"/>
    <path class="p-cap" d="M66 56c-10-24 16-42 57-43 42 0 67 17 57 42-34-10-80-10-114 1z"/>
    <path class="p-black" d="M64 56c36-13 82-13 118-1l3 13c-40-11-84-11-124 1z"/>
    <path d="M123 22l4 8 9 1-6 7 1 9-8-4-8 4 1-9-6-7 9-1z" fill="#f4b62c"/>
  </g>
  <path class="p-black" d="M66 176c-20 10-30 30-24 52l26 4c6-18 14-32 22-44z"/>
  <g class="p-arm">
    <path class="p-black" d="M170 164c22 0 42 12 52 32l-20 18c-14-10-30-16-42-16z"/>
    <path d="M205 197l13-9 13 18-13 9z" fill="#b9793f" stroke="#20262c" stroke-width="3.4" stroke-linejoin="round"/>
    <path d="M205 214l34-3 2 13-34 3z" fill="#c42f26" stroke="#20262c" stroke-width="3.4" stroke-linejoin="round"/>
  </g>
</svg>`;
