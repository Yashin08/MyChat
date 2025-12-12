export const checkLoggedIn = (req, res, next) => {
    if (req.session.user) {
        next();
    } else {
        res.redirect('/login');
    }
};

export const byPassLogin = (req, res, next) => {
    if (!req.session.user) {
        next();
    } else {
        res.redirect('/');
    }
};