import type { AvatarTexts } from './en';

export const RU: AvatarTexts = {
  photo: 'Фото',
  square: 'Квадрат, который будет показан',
  hint: mb => `JPG, PNG или WebP, до ${mb} МБ. Фото видят все.`,
  zoom: 'Масштаб',
  x: 'Влево – вправо',
  y: 'Вверх – вниз',
  saving: 'Сохраняем…',
  save: 'Сохранить фото',
  remove: 'Убрать фото',
  tooBig: mb => `Фото больше ${mb} МБ`,
  broken:
    'Этот файл не удаётся показать как фото. Снимок с iPhone (HEIC) сохраните в формате JPEG',
};
