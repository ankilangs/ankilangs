// Shows one of the sentences, mostly another one from day to day, so that you do not learn one by heart.
// It depends only on the date: question and answer always show the same sentence. The card "Word" is
// one sentence ahead, so it does not show the sentence of "Meaning" from the same day.
(function () {
  var now = new Date();
  var day = Math.floor((now.getTime() / 60000 - now.getTimezoneOffset()) / 1440 - 4 / 24);
  // Mixed well: Anki often waits 2, 10 or 30 days, and the sentence must not repeat with the interval.
  var mixed = Math.imul(day ^ (day >>> 16), 0x85ebca6b);
  mixed = Math.imul(mixed ^ (mixed >>> 13), 0xc2b2ae35);
  mixed = (mixed ^ (mixed >>> 16)) >>> 0;
  document.querySelectorAll(".sentences").forEach(function (box) {
    var chosen = (mixed + Number(box.dataset.shift)) % box.children.length;
    var others = box.classList.contains("others");
    Array.prototype.forEach.call(box.children, function (sentence, i) {
      sentence.style.display = (i === chosen) !== others ? "block" : "none";
    });
  });
})();
