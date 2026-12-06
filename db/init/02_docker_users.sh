#!/bin/bash
set -euo pipefail

echo "Configuring Docker container database users for CLASSROOM_DB..."

mysql -u root -p"${MYSQL_ROOT_PASSWORD}" <<-EOSQL
  DROP USER IF EXISTS 'app_applicant'@'%', 'app_admin'@'%', 'analyst'@'%';

  CREATE USER 'app_applicant'@'%' IDENTIFIED BY '${DB_APPLICANT_PASSWORD}'
    FAILED_LOGIN_ATTEMPTS 5 PASSWORD_LOCK_TIME 1;
  CREATE USER 'app_admin'@'%' IDENTIFIED BY '${DB_ADMIN_PASSWORD}'
    FAILED_LOGIN_ATTEMPTS 5 PASSWORD_LOCK_TIME 1;
  CREATE USER 'analyst'@'%' IDENTIFIED BY '${DB_ANALYST_PASSWORD}'
    FAILED_LOGIN_ATTEMPTS 5 PASSWORD_LOCK_TIME 1;

  GRANT 'r_applicant' TO 'app_applicant'@'%';
  GRANT 'r_admin'     TO 'app_admin'@'%';
  GRANT 'r_analyst'   TO 'analyst'@'%';

  SET DEFAULT ROLE ALL TO 'app_applicant'@'%', 'app_admin'@'%', 'analyst'@'%';
  FLUSH PRIVILEGES;
EOSQL

echo "Docker database users configured successfully."
