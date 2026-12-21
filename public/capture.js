const form = document.querySelector("form");
const feedback = document.querySelector("output");
const dateField = form.elements.namedItem("date");
function today() {
  const d = new Date();
  dateField.value = new Date(d.getTime() - d.getTimezoneOffset() * 60000)
    .toISOString()
    .slice(0, 10);
}
today();
form.addEventListener("submit", (event) => {
  event.preventDefault();
  try {
    const owner = localStorage.getItem("ff-active");
    if (!owner) {
      feedback.textContent = "Sign in online once before using offline entry.";
      return;
    }
    const values = Object.fromEntries(new FormData(form));
    if (!values.category.trim()) {
      feedback.textContent = "Enter a category";
      return;
    }
    const ref = "draft:" + crypto.randomUUID();
    localStorage.setItem(
      "ff:" + owner + ":" + ref,
      JSON.stringify({
        ...values,
        category: values.category.trim(),
        finance_ref: ref,
      }),
    );
    form.reset();
    today();
    feedback.textContent =
      "Draft saved. Review it in Family Finance after reconnecting.";
  } catch {
    feedback.textContent = "Draft not saved. Check browser storage.";
  }
});
