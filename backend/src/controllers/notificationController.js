import {
  listUserNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../services/notificationService.js";

const getNotifications = async (req, res, next) => {
  try {
    const data = await listUserNotifications(req.user.id, req.query);
    res.status(200).json(data);
  } catch (error) {
    next(error);
  }
};

const readNotification = async (req, res, next) => {
  try {
    const notification = await markNotificationRead(req.params.id, req.user.id);
    res.status(200).json({ notification });
  } catch (error) {
    next(error);
  }
};

const readAllNotifications = async (req, res, next) => {
  try {
    const result = await markAllNotificationsRead(req.user.id);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
};

export { getNotifications, readNotification, readAllNotifications };
