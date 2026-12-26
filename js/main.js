const objs = document.querySelectorAll('a.obj');
const canHover = window.matchMedia('(hover: hover)').matches;

function clearFlipped() {
  objs.forEach((el) => el.classList.remove('is-flipped'));
}

objs.forEach((el) => {
  el.addEventListener('click', (e) => {
    if (!canHover && !el.classList.contains('is-flipped')) {
      e.preventDefault();
      clearFlipped();
      el.classList.add('is-flipped');
      return;
    }

    if (el.getAttribute('href') === '#') {
      e.preventDefault();
      return;
    }
  });
});

document.addEventListener('click', (e) => {
  if (!e.target.closest('a.obj')) clearFlipped();
});
