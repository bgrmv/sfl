import type { KitTexts } from './en';

export const RU: KitTexts = {
  loading: 'Загрузка…',
  options: 'Варианты',
  form: {
    label: 'Форма:',
    hurt: 'травма в одном из таймов',
    injured: 'Травма',
    noHalf: 'не доиграл ни одного тайма',
    unknown: 'Неизвестно',
    noHalves: 'не записано, за кого он играл в каждом тайме',
  },
  metric: {
    about: name => `Что значит «${name}»`,
    example: 'Пример:',
  },
  fan: 'Болельщик',
  inMemory: 'Светлая память',
  shirt: number => `Номер ${number}`,
  shirtCaptain: number => `Номер ${number}, капитан`,
  systems: 'Система счёта',
};
