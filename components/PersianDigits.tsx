"use client";

import { useLayoutEffect } from "react";

const PERSIAN_DIGITS = "۰۱۲۳۴۵۶۷۸۹";

function convertTextNode(node: Text) {
  if (!/[0-9]/.test(node.data)) return;

  const parent = node.parentElement;
  if (!parent || parent.closest(
    "script, style, noscript, textarea, input, select, option, code, pre, kbd, samp, svg, [contenteditable='true']"
  )) {
    return;
  }

  node.data = node.data.replace(/[0-9]/g, (digit) =>
    PERSIAN_DIGITS[Number(digit)]
  );
}

function convertVisibleNumbers(root: Node) {
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let current: Node | null;

  while ((current = walker.nextNode())) {
    convertTextNode(current as Text);
  }
}

export default function PersianDigits() {
  useLayoutEffect(() => {
    if (!document.body) return;

    convertVisibleNumbers(document.body);

    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === "characterData") {
          convertTextNode(mutation.target as Text);
        }

        for (const addedNode of mutation.addedNodes) {
          if (addedNode.nodeType === Node.TEXT_NODE) {
            convertTextNode(addedNode as Text);
          } else if (addedNode.nodeType === Node.ELEMENT_NODE) {
            convertVisibleNumbers(addedNode);
          }
        }
      }
    });

    observer.observe(document.body, {
      subtree: true,
      childList: true,
      characterData: true,
    });

    return () => observer.disconnect();
  }, []);

  return null;
}
