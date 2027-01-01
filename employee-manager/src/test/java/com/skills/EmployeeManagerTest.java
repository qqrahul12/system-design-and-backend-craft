package com.skills;

import com.skills.model.Company;
import com.skills.model.Employee;
import com.skills.model.Salary;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;
import org.springframework.boot.test.autoconfigure.orm.jpa.TestEntityManager;
import org.springframework.test.context.ContextConfiguration;

import static org.junit.jupiter.api.Assertions.*;

/** Maps the entities with the Hibernate version Spring Boot manages, on an embedded H2 database. */
@DataJpaTest
@ContextConfiguration(classes = App.class)
class EmployeeManagerTest {

    @Autowired TestEntityManager em;
    @Value("${spring.jpa.hibernate.ddl-auto:unset}") String ddlAuto;

    @Test
    void loadsApplicationPropertiesFromTheClasspath() {
        assertEquals("update", ddlAuto);
    }

    @Test
    void persistsAnEmployee() {
        Employee employee = new Employee();
        employee.setName("Asha");
        employee.setYearsOfExperience(4);
        Long id = em.persistFlushFind(employee).getId();

        em.clear();
        assertEquals("Asha", em.find(Employee.class, id).getName());
    }

    @Test
    void salaryBelongsToACompany() {
        Company company = new Company();
        company.setName("Acme");
        em.persist(company);
        Salary salary = new Salary();
        salary.setCompany(company);

        assertEquals("Acme", em.persistFlushFind(salary).getCompany().getName());
    }
}
