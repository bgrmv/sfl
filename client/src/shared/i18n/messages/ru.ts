import { numberText, plural } from '../words';
import type { MessageTexts } from './en';

const OFFLINE =
  'Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.';
const SERVER = 'Ошибка на сервере. Попробуйте позже.';

/** After «не меньше» and «не больше»: 1 символа, 21 символа, 5 символов. */
const letters = (count: number) =>
  `${numberText(count)} ${plural('ru', count, {
    one: 'символа',
    few: 'символов',
    many: 'символов',
    other: 'символов',
  })}`;

export const RU: MessageTexts = {
  close: 'Закрыть',
  copied: 'Скопировано',
  idCopied: 'ID скопирован',
  offline: OFFLINE,
  server: SERVER,
  sessionExpired: 'Сеанс закончился. Войдите ещё раз.',
  broken: 'Что-то пошло не так. Если это повторится, обновите страницу.',
  moreIssues: count => `…и ещё ${count}`,
  codes: {
    BAD_REQUEST:
      'Не получилось. Проверьте, что вы ввели, и попробуйте ещё раз.',
    VALIDATION_FAILED: 'Проверьте, что вы ввели, и попробуйте ещё раз.',
    UNAUTHORIZED: 'Для этого нужно войти.',
    FORBIDDEN: 'У вас нет доступа к этому.',
    NOT_FOUND: 'Здесь ничего нет: запись удалили или адрес неверный.',
    CONFLICT: 'Данные изменились. Обновите страницу и попробуйте ещё раз.',
    TOO_MANY_REQUESTS: 'Слишком много попыток. Попробуйте позже.',
    INTERNAL_ERROR: SERVER,
    NETWORK_ERROR: OFFLINE,
  },
  reasons: {
    ACCOUNT_BLOCKED: 'Учётная запись заблокирована',
    ACCOUNT_CLOSED: 'Учётная запись закрыта',
    ADMIN_LEAVES:
      'Администратор не может удалить свою учётную запись: сначала передайте роль другому',
    ALREADY_EXISTS: 'Такая запись уже есть',
    CALENDAR_CLOSED: 'Календарь матчей закрыт',
    CLAIM_DECIDED: 'По этой заявке уже есть решение',
    CLAIM_NOT_FOUND: 'Заявка не найдена',
    CLAIM_WAITING: 'Ваша заявка уже ждёт ответа',
    COMMENT_NOT_FOUND: 'Комментарий не найден',
    GAME_NOT_FOUND: 'Матч не найден',
    GOOGLE_NO_PHOTO: 'В аккаунте Google нет фото',
    GOOGLE_PHOTO_BROKEN: 'Не удалось прочитать фото из Google',
    GOOGLE_SILENT: 'Google не отвечает, попробуйте позже',
    INVALID_ID: 'Неверный адрес',
    INVALID_SEASON: 'Такого сезона нет',
    LINKED_TO_PLAYER: 'Ваша учётная запись уже связана с игроком',
    NO_GAME_AHEAD: 'Ближайшего матча пока нет',
    NOTIFICATION_NOT_FOUND: 'Уведомление не найдено',
    PHOTO_DAMAGED: 'Фото повреждено, его не удалось прочитать',
    PHOTO_FORMAT:
      'Подходят только фото JPEG, PNG и WebP. Фото с iPhone (HEIC) сначала сохраните как JPEG',
    PHOTO_NOT_FOUND: 'Фото не найдено',
    PHOTO_REQUIRED: 'Выберите фото',
    PHOTO_TOO_LARGE: 'Фото слишком большое: не больше 50 мегапикселей',
    PLAYER_CLOSED: 'Учётная запись этого игрока закрыта',
    PLAYER_NOT_FOUND: 'Игрок не найден',
    PLAYER_TAKEN: 'У этого игрока уже есть учётная запись',
    TAG_NOT_FOUND: 'Тег не найден',
    USER_NOT_FOUND: 'Пользователь не найден',
  },
  fields: {
    name: 'Имя',
    surname: 'Фамилия',
    nickname: 'Ник',
    email: 'Email',
    text: 'Текст',
    message: 'Сообщение',
  },
  rules: {
    required: () => 'заполните это поле',
    too_short: limit => `не меньше ${letters(limit)}`,
    too_long: limit => `не больше ${letters(limit)}`,
    email: () => 'введите правильный адрес',
    other: () => 'проверьте, что вы ввели',
  },
  whole: {
    consent: 'Чтобы продолжить, согласитесь с политикой конфиденциальности',
    birthDate: 'Дата рождения должна быть не раньше 1900 года и не в будущем',
  },
};
