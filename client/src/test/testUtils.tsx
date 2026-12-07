import React from "react";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";
import { MemoryRouter } from "react-router-dom";
import { HelmetProvider } from "react-helmet-async";
import { render, RenderOptions } from "@testing-library/react";
import { ChakraUIProvider } from "@/components/ui/provider";
import userReducer from "@/store/userSlice";
import { RootState } from "@/store/store";

export interface TestUserState {
  isLoggedIn: boolean;
  displayName: string | null;
  email: string | null;
  userId: string | null;
  encryptionStatus: string | null;
  isAdmin: boolean;
}

export const defaultLoggedInUser: TestUserState = {
  isLoggedIn: true,
  displayName: "Test User",
  email: "test@example.com",
  userId: "user-123",
  encryptionStatus: "MIGRATED",
  isAdmin: false,
};

export function createTestStore(preloadedUser?: Partial<TestUserState>) {
  const defaultState: RootState = {
    user: {
      isLoggedIn: false,
      displayName: null,
      email: null,
      userId: null,
      encryptionStatus: null,
      isAdmin: false,
      ...preloadedUser,
    },
  };

  return configureStore({
    reducer: {
      user: userReducer,
    },
    preloadedState: defaultState,
  });
}

interface RenderWithProvidersOptions extends Omit<RenderOptions, "wrapper"> {
  route?: string;
  preloadedUser?: Partial<TestUserState>;
  withRouter?: boolean;
}

export function renderWithProviders(
  ui: React.ReactElement,
  {
    route = "/",
    preloadedUser,
    withRouter = true,
    ...renderOptions
  }: RenderWithProvidersOptions = {}
) {
  const store = createTestStore(preloadedUser);

  const Wrapper: React.FC<{ children: React.ReactNode }> = ({ children }) => {
    const content = (
      <ChakraUIProvider>
        <Provider store={store}>
          <HelmetProvider>{children}</HelmetProvider>
        </Provider>
      </ChakraUIProvider>
    );

    if (!withRouter) {
      return content;
    }

    return <MemoryRouter initialEntries={[route]}>{content}</MemoryRouter>;
  };

  return {
    store,
    ...render(ui, { wrapper: Wrapper, ...renderOptions }),
  };
}
