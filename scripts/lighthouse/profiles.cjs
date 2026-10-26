const devices = ["mobile", "desktop"];
const profiles = {
  public: ["/", "/login"],
  student: ["/portal", "/certificates"],
  teacher: ["/portal", "/certificates"],
  admin: ["/portal", "/certificates"],
};

module.exports = { devices, profiles };
