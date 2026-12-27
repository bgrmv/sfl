import type { AccessTexts } from './en';

export const RU: AccessTexts = {
  newHere:
    'Вы здесь впервые? Продолжите с Google: учётная запись создаётся за один шаг.',
  sent: address =>
    `Спасибо! Когда администратор откроет доступ, войдите через Google с адресом ${address}`,
  open: 'Ещё нет доступа? Запросите его',
  title: 'Запрос доступа',
  nickname: 'Ник (если есть)',
  address: 'Ваш адрес Google',
  addressHint:
    'Его видят только организаторы. С этим адресом вы будете входить через Google.',
  sending: 'Отправляем…',
  send: 'Отправить запрос',
};
