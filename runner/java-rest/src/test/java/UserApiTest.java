import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class UserApiTest {
    private MockMvc mvc;
    @BeforeEach void setup() {
        UserRepository repository = id -> id == 7 ? Optional.of(new User(7, "Ada")) : Optional.empty();
        mvc = MockMvcBuilders.standaloneSetup(new UserController(new UserService(repository))).build();
    }
    @Test void zeroRejected() throws Exception { mvc.perform(get("/api/users/0")).andExpect(status().isBadRequest()); }
    @Test void negativeRejected() throws Exception { mvc.perform(get("/api/users/-5")).andExpect(status().isBadRequest()); }
    @Test void existingUser() throws Exception { mvc.perform(get("/api/users/7")).andExpect(status().isOk()).andExpect(jsonPath("$.id").value(7)).andExpect(jsonPath("$.name").value("Ada")); }
    @Test void missingUser() throws Exception { mvc.perform(get("/api/users/99")).andExpect(status().isNotFound()); }
}
