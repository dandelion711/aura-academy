export const homeworkLoadingRussian = {
  "Loading homework…": "Загружаем историю домашних заданий…",
  "Updating homework…": "Обновляем историю домашних заданий…",
  "Checking homework…": "Проверяем домашние задания…",
  "Could not check homework.": "Не удалось проверить домашние задания.",
  "Could not load homework. Try again.":
    "Не удалось загрузить домашние задания. Попробуйте ещё раз.",
  "Retry homework": "Повторить загрузку заданий",
  "Not completed or below expectations": "Не выполнено или ниже ожидаемого уровня",
};
export const homeworkLoadingEnglish = Object.fromEntries(
  Object.keys(homeworkLoadingRussian).map((message) => [message, message]),
) as { [Key in keyof typeof homeworkLoadingRussian]: Key };
