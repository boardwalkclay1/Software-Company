/**
 * GO TIME STUDIO - TEXT ACTIONS
 * Go Time Software
 *
 * Adds and styles text on photos and videos.
 */

import { findFont } from "../fonts.js";

const COLORS = {
  white: "#ffffff",
  black: "#000000",
  red: "#ff3b30",
  orange: "#ff9500",
  yellow: "#ffcc00",
  gold: "#ffba25",
  green: "#34c759",
  blue: "#00aeff",
  purple: "#af52de",
  pink: "#ff2d92",
  gray: "#8e8e93",
  grey: "#8e8e93"
};

const POSITIONS = {
  top: { y: 0.12 },
  center: { y: 0.5 },
  middle: { y: 0.5 },
  bottom: { y: 0.88 },
  left: { x: 0.25 },
  right: { x: 0.75 }
};

export function createTextActions({ editor, tools } = {}) {
  function update(changes) {
    const result = editor.updateText(changes);
    tools?.selectTool("text");
    return result;
  }

  function current() {
    const text = editor.getSelectedText();
    if (!text) throw new Error("Add some text first.");
    return text;
  }

  const toggle = name => () => update({ [name]: !current()[name] });

  return {
    addText: command => {
      const text = String(command.text ?? "").trim();
      const result = editor.addText(text ? { text } : {});
      tools?.selectTool("text");
      return result;
    },

    editText: command => update({ text: String(command.text) }),

    setFont: command => {
      const font = findFont(command.font);
      if (!font) throw new Error(`Unknown font: ${command.font}`);
      return update({ font });
    },

    setTextColor: command => {
      const color = COLORS[String(command.color).toLowerCase()];
      if (!color) throw new Error(`Unknown text colour: ${command.color}`);
      return update({ color });
    },

    textBigger: () => update({ size: current().size * 1.25 }),
    textSmaller: () => update({ size: current().size * 0.8 }),
    toggleBold: toggle("bold"),
    toggleItalic: toggle("italic"),
    toggleOutline: toggle("outline"),
    toggleTextBackground: toggle("background"),

    moveText: command => {
      const position = POSITIONS[String(command.position).toLowerCase()];
      if (!position) throw new Error("Say top, center, bottom, left or right.");
      return update(position);
    },

    deleteText: () => editor.removeText(),
    duplicateText: () => {
      const result = editor.duplicateText();
      tools?.selectTool("text");
      return result;
    },
    applyTextStyle: command => {
      const result = editor.applyTextStyle(String(command.style).toLowerCase());
      tools?.selectTool("text");
      return result;
    }
  };
}
