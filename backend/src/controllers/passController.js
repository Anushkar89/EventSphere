import {
  generateOrRetrievePass,
  generateTicketPdf,
  getParticipantPasses,
  getPassById,
  validatePassToken,
} from "../services/passService.js";

const generatePass = async (req, res, next) => {
  try {
    const result = await generateOrRetrievePass(req.body, req.user);
    res.status(result.created ? 201 : 200).json({
      message: result.created
        ? "QR pass generated successfully."
        : "Existing QR pass retrieved.",
      pass: result.pass,
    });
  } catch (error) {
    next(error);
  }
};

const listMyPasses = async (req, res, next) => {
  try {
    const passes = await getParticipantPasses(req.user);
    res.status(200).json({ passes });
  } catch (error) {
    next(error);
  }
};

const getPassDetails = async (req, res, next) => {
  try {
    const pass = await getPassById(req.params.id, req.user);
    res.status(200).json({ pass });
  } catch (error) {
    next(error);
  }
};

const downloadTicket = async (req, res, next) => {
  try {
    const ticket = await generateTicketPdf(req.params.id, req.user);
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${ticket.filename}"`
    );
    res.setHeader("Cache-Control", "no-store");
    res.status(200).send(ticket.buffer);
  } catch (error) {
    next(error);
  }
};

const validatePass = async (req, res, next) => {
  try {
    const result = await validatePassToken(req.body, req.user);
    res.status(result.httpStatus).json(result.body);
  } catch (error) {
    next(error);
  }
};

export {
  generatePass,
  listMyPasses,
  getPassDetails,
  downloadTicket,
  validatePass,
};
