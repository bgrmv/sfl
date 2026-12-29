import type { MediaTexts } from './en';

export const RU: MediaTexts = {
  photo: 'Фото',
  video: 'Видео',
  empty: 'Фотографий пока нет.',
  open: title => `Открыть: ${title}`,
  play: 'Смотреть',
  stop: 'Остановить',
  moving: 'Гифка',
  cannotPlay:
    'Этот браузер не может показать видео. Обновите его или скачайте файл.',
  playIt: title => `Смотреть: ${title}`,
  close: 'Закрыть',
  previous: 'Назад',
  next: 'Дальше',
  at: (place, all) => `${place} из ${all}`,
  ofGame: number => `матч ${number}`,
  onYouTube: 'Открыть на YouTube',
  download: 'Скачать',
  copy: 'Скопировать ссылку',
  copied: 'Скопировано',
  people: 'На этом фото',
  tags: 'Теги',
  all: 'Все фото из списка',
  photosCount: n => `${n} фото`,
  videosCount: n => `${n} видео`,
  openAll: n => `Открыть весь альбом: ${n}`,
};
