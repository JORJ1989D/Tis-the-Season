# 100 menu and UI improvements (version 0.10.0)

Every item below is in the code. Square corners everywhere: a browser check over the title, all four menu tabs, the alert and the HUD found no element with a non-zero corner radius.

## Navigation (1–19)
1. Bottom tab bar like an iPhone app 2. Four tabs: Tours, Characters, Awards, Settings 3. Blue tint on the active tab 4. Frosted tab bar with hairline and safe-area padding 5. Unlocked-achievement badge on the Awards tab 6. Large collapsing title 7. Title shrinks to a centered inline title on scroll 8. Per-tab titles 9. Tap the title to scroll to top 10. Each tab remembers its scroll position 11. Menu slides in like a pushed screen 12. Tab content cross-fades 13. Esc returns from the menu to the game 14. Esc or P opens the menu in game 15. "/" focuses the search field 16. Esc closes an alert 17. Floating centered tab bar on wide screens 18. Subtitle summary per tab 19. Progress bar under the title

## Search and lists (20–42)
20. Search field with magnifier 21. Clear (✕) button 22. Cancel button while searching 23. Focus highlight on search 24. Result count in the section header 25. Query echoed in the header 26. Empty state with icon 27. "Clear filters" button 28. Region chips 29. Horizontally scrolling chips 30. Sort by difficulty 31. Chevrons on rows 32. Row press highlight 33. NEW badge on the farm map 34. LAST badge on the last played display 35. Progress bar on each row 36. Bar turns green when complete 37. Green "Complete" label 38. "Continue" card for the last tour 39. Card shows star progress 40. Haptic tick on favorite, tab and row taps 41. Accessible labels on Tour buttons 42. Region and filter reset together

## Characters tab (43–54)
43. Own Characters tab 44. "You are playing as" card 45. Random character button 46. Search across all 140 characters 47. Show chips with character counts 48. Header with show name and count 49. Check mark and "Selected" label 50. Show-colored icons 51. Two-line descriptions 52. Footnote that models are tributes 53. Card updates instantly on selection 54. Character swaps live in the game

## Awards tab (55–60)
55. Stat cards grid 56. Icons on stats 57. Photos stat 58. Achievement counts in header 59. "Unlocked" label 60. Locked achievements dimmed

## Settings (61–84)
61. Sections: Graphics, Audio, Controls, Interface, Accessibility, Keyboard, Save data, About 62. Explanatory footers 63. Slider value labels 64. iOS-style slider thumbs 65. Live graphics-mode description 66. Minimap toggle 67. Compass toggle 68. Crosshair toggle 69. HUD size slider 70. Reduce transparency 71. Bold text 72. Starting camera (first, third, drone) 73. Haptics toggle 74. Restore default settings 75. Reset-progress confirmation alert 76. Import-failed alert 77. "Save code copied" notice 78. Import field gets focus 79. Keyboard shortcut list 80. Storage size readout 81. Version row 82. What's new 83. Switch accessibility role 84. Larger text applies to menu rows

## HUD (85–95)
85. Compass strip with heading 86. Minimap north marker 87. Notification-style toast 88. Safe-area aware top panel 89. Monospace FPS badge 90. Photo flash 91. Photo haptic 92. Crosshair hidden in third person, drone and on phones 93. Kilometer distance formatting 94. HUD size scales HUD text 95. Top panel narrowed so it never hits the compass

## Dialogs and overlays (96–100)
96. iOS spinner on the loading screen 97. Indeterminate progress bar 98. Rotating loading tips 99. Title screen app icon and version 100. "All displays and characters" button on the title screen

## Also added
iOS alert dialog component, action sheet grabber and slide-up, scrim fade, focus rings, reduced-motion and high-contrast support, disabled styles, tap-highlight removal, tablist roles.

## Honest notes
- Haptics use the Vibration API. iPhone Safari does not support it, so on iPhone those taps are silent.
- Checked in Chrome desktop and Chrome's iPhone emulation, not on a real iPhone.
