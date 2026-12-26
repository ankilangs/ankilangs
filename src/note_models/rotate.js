// Shows one of several texts, mostly another one from day to day: a sentence of a word (prototypes) or a
// shape of a letter (alphabet). So you do not learn one by heart, and it stays one card.
// It depends only on the date: question and answer always show the same text. With a data-shift of 1, a card
// is one text ahead of another card of the same note.
(function () {
  var now = new Date();
  var day = Math.floor((now.getTime() / 60000 - now.getTimezoneOffset()) / 1440 - 4 / 24);
  // Mixed well: Anki often waits 2, 10 or 30 days, and the text must not repeat with the interval.
  var mixed = Math.imul(day ^ (day >>> 16), 0x85ebca6b);
  mixed = Math.imul(mixed ^ (mixed >>> 13), 0xc2b2ae35);
  mixed = (mixed ^ (mixed >>> 16)) >>> 0;
  document.querySelectorAll(".changing").forEach(function (box) {
    var chosen = (mixed + Number(box.dataset.shift)) % box.children.length;
    var others = box.classList.contains("others");
    Array.prototype.forEach.call(box.children, function (text, i) {
      text.style.display = (i === chosen) !== others ? "block" : "none";
    });
  });
})();
