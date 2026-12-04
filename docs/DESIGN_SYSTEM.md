# Design system — draft
Theme: Christmas at Our Home. Rich evergreen decorations, warm golden lights, wreaths, gifts, light snow, cozy cabin. Every screen shares visual language.
## Proposed tokens
Pine #0B281E; forest #1D4935; gold #DDB66C; cream #F6ECD8; red #922F38. Use cream/gold on dark green with verified contrast; red sparingly for emphasis. Serif display headings, readable sans-serif body. Spacing base 4px, consistent 8/16/24/32px rhythm. Use visible focus rings and 44px minimum touch targets.
## Layout
TV: 16:9, no scrolling, safe margins, primary content readable from distance; test at 1080p and 720p. Homepage five equal navigation cards. Memories photo focal point, contain rather than crop by default. Sharing large prompt, QR and rotating cards. Tree ornament text readable via rotating highlight. Quiz large question/options/timer, separate results. Prayer cards with consent controls on phone, no input form needed on TV.
Mobile: single column, active prompt, clear input, submit, confirmation, loading/error/reconnect states; keyboard must not cover action. Admin: restrained decoration, clear hierarchy, preview, distinct active state, confirm destructive actions.
Motion: subtle snow and twinkle, smooth transitions, reduced-motion preference, no flashing or obstructing content. Background art separate from real semantic UI; no baked-in buttons/text. Optimize assets and avoid autoplay audio before user gesture.
Accessibility: target WCAG 2.2 AA; verify contrast, keyboard, labels, focus, status announcements.
Mockups are concept references, not pixel-perfect requirements. Detailed component specs and responsive review remain pending.