let pending;

export function loadPracticeCatalog(source) {
  if (!pending) {
    pending = fetch(source, {credentials: "same-origin"}).then(response => {
      if (!response.ok) throw new Error("题库加载失败。");
      return response.json();
    }).then(topics => {
      if (!Array.isArray(topics) || !topics.length || topics.some(topic => !Array.isArray(topic.questions))) {
        throw new Error("题库格式有误。");
      }
      return topics;
    }).catch(error => {
      pending = undefined;
      throw error;
    });
  }
  return pending;
}
