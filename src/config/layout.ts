export const CANVAS = {
  WIDTH: 320,
  HEIGHT: 240,
  SCALE: 2,
} as const;

export const BATTLE_LAYOUT = {
  COMBAT_ZONE: { x: 0, y: 0, w: 320, h: 160 },
  GROUND_STRIP: { x: 0, y: 160, w: 320, h: 16 },
  UI_PANEL: { x: 0, y: 176, w: 320, h: 64 },
  RIVAL: {
    SPRITE_POS: { x: 180, y: 8 },    // top-left; sprite ocupa (200,8)→(296,104)
    SPRITE_SIZE: 96,
    INFO_POS: { x: 8, y: 8 },
    HP_BAR_OFFSET_Y: 14,
    HP_TEXT_OFFSET_Y: 26,
    ESTADO_OFFSET_X: 64,
  },
  ALLY: {
    SPRITE_POS: { x: 16, y: 64 },    // top-left; sprite ocupa (16,64)→(112,160), borde inferior sobre la franja de suelo
    SPRITE_SIZE: 96,
    INFO_POS: { x: 176, y: 120 },
    HP_BAR_OFFSET_Y: 14,
    HP_TEXT_OFFSET_Y: 26,
    ESTADO_OFFSET_X: 64,
  },
} as const;

export const DIALOG_LAYOUT = {
  BOX_Y: 176,
  TEXT_OFFSET_X: 8,
  TEXT_OFFSET_Y: 8,
  WORD_WRAP_WIDTH: 300,
  CHAR_DELAY_MS: 30,
} as const;

export const BATTLE_MENU_LAYOUT = {
  ITEM_X: 220,
  CURSOR_X: 210,
  ITEM_Y0: 184,
  ITEM_STEP: 14,
} as const;

export const MOVE_MENU_LAYOUT = {
  ROW0_Y: 184,
  ROW_STEP: 26,
  COL0_X: 8,
  COL_STEP: 156,
  CURSOR_OFFSET_X: -8,
} as const;

export const ITEM_MENU_LAYOUT = {
  ITEM_X: 16,
  CURSOR_X: 8,
  ITEM_Y0: 184,
  ITEM_STEP: 16,
} as const;

export const OVERWORLD_LAYOUT = {
  DEBUG_TEXT_POS: { x: 2, y: 2 },
  DIALOG_BOX: { x: 0, y: 176, w: 320, h: 64 },
  DIALOG_TEXT_POS: { x: 8, y: 184 },
  SHOP_OPTION_SI: { x: 196, y: 222 },
  SHOP_OPTION_NO: { x: 256, y: 222 },
} as const;

export const MENU_LAYOUT = {
  TITLE_Y: 90,
  SUBTITLE_Y: 120,
  PRESS_START_OFFSET_FROM_BOTTOM: 40,
} as const;

export const CATALOG_LAYOUT = {
  // Vista índice
  TITLE_Y: 4,
  LIST_Y0: 28,
  LIST_ITEM_H: 14,
  VIEWPORT_ROWS: 14,
  CURSOR_X: 4,
  SELLO_X: 12,
  NOMBRE_X: 20,
  TIPO_X: 312,   // borde derecho, = GAME_WIDTH - 8; origin(1,0)
  LIST_CHAR_W: 7,          // Press Start 2P es monoespaciada: avance = font-size (7px)
  NOMBRE_TIPO_GAP: 7,      // separación mínima nombre ↔ tipo (1 carácter)
  SELLO_SIZE: 4,
  SELLO_OFFSET_Y: 2,       // top del sello relativo al top del texto de 7px (centrado)
  TEXT_X: 14,
  FOOTER_Y: 228,
  SCROLL_ARROW_UP_X: 160,
  SCROLL_ARROW_UP_Y: 19,
  SCROLL_ARROW_DOWN_X: 160,
  SCROLL_ARROW_DOWN_Y: 216,
  SCROLL_ARROW_H: 4,       // filas del triángulo; ancho de base = 2·H − 1
  SCROLL_BLINK_DURATION: 450,
  SCROLL_BLINK_ALPHA_MIN: 0.2,

  // Vista ficha
  FICHA_SPRITE_CX: 40,   // centro x del sprite 64×64 (x=8..72)
  FICHA_SPRITE_CY: 56,   // centro y del sprite 64×64 (y=24..88)
  FICHA_SPRITE_SIZE: 64,
  FICHA_INFO_X: 80,
  FICHA_ESTADO_Y: 38,
  FICHA_ESTADO_TEXT_DX: 8, // texto de estado a la derecha del sello
  FICHA_SEP_Y: 96,
  FICHA_DESC_Y: 104,
} as const;
